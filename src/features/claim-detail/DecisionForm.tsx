'use client';

import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DENIAL_REASON_LABELS, NOTE_MIN_LENGTH, QUEUE_LABELS } from '@/domain/constants';
import {
  DENIAL_REASONS,
  QUEUES,
  type DecisionAction,
  type DenialReason,
  type Queue,
} from '@/domain/types';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { ClaimDetail } from '@/services/claimService';

export type DialogDecisionAction = Exclude<DecisionAction, 'START_REVIEW'>;

export interface DecisionFormValues {
  note?: string;
  approvedAmount?: number;
  denialReason?: DenialReason;
  newQueue?: Queue;
}

interface DecisionFormFields {
  note: string;
  approvedAmount: string;
  denialReason: string;
  newQueue: string;
}

const NOTE_MAX_LENGTH = 1000;

const NOTE_REQUIRED_ACTIONS: readonly DialogDecisionAction[] = [
  'REQUEST_INFO',
  'REROUTE',
  'DENY',
  'ADD_NOTE',
];

const NOTE_PLACEHOLDERS: Record<DialogDecisionAction, string> = {
  REQUEST_INFO: 'Tell the claimant what information is needed.',
  RECEIVE_INFO: 'Optional note about the information received.',
  REROUTE: 'Explain why this claim is moving to another queue.',
  APPROVE: 'Optional note about the approval.',
  DENY: 'Explain why this claim is being denied.',
  ADD_NOTE: 'Enter a note for the audit trail.',
};

const SUBMIT_LABELS: Record<DialogDecisionAction, string> = {
  REQUEST_INFO: 'Request information',
  RECEIVE_INFO: 'Mark information received',
  REROUTE: 'Reroute claim',
  APPROVE: 'Approve claim',
  DENY: 'Deny claim',
  ADD_NOTE: 'Add note',
};

function isNoteRequired(action: DialogDecisionAction): boolean {
  return NOTE_REQUIRED_ACTIONS.includes(action);
}

function buildDecisionSchema(action: DialogDecisionAction, claim: ClaimDetail) {
  return z
    .object({
      note: z.string(),
      approvedAmount: z.string(),
      denialReason: z.string(),
      newQueue: z.string(),
    })
    .superRefine((values, ctx) => {
      const note = values.note.trim();

      if (isNoteRequired(action)) {
        if (note.length < NOTE_MIN_LENGTH) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['note'],
            message: `Enter a note of at least ${NOTE_MIN_LENGTH} characters.`,
          });
        }
      }

      if (note.length > NOTE_MAX_LENGTH) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['note'],
          message: `Note must be ${NOTE_MAX_LENGTH} characters or fewer.`,
        });
      }

      if (action === 'REROUTE') {
        if (values.newQueue.length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['newQueue'],
            message: 'Select a queue.',
          });
        } else if (!(QUEUES as readonly string[]).includes(values.newQueue)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['newQueue'],
            message: 'Select a valid queue.',
          });
        } else if (values.newQueue === claim.queue) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['newQueue'],
            message: 'Choose a queue other than the current one.',
          });
        }
      }

      if (action === 'APPROVE') {
        const rawAmount = values.approvedAmount.trim();
        const amount = Number(rawAmount);

        if (rawAmount.length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['approvedAmount'],
            message: 'Enter an approved amount.',
          });
        } else if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount <= 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['approvedAmount'],
            message: 'Enter a whole dollar amount greater than 0.',
          });
        } else if (amount > claim.claimedAmount) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['approvedAmount'],
            message: `Approved amount cannot be more than the claimed amount (${formatMoney(claim.claimedAmount)}).`,
          });
        }
      }

      if (action === 'DENY') {
        if (!(DENIAL_REASONS as readonly string[]).includes(values.denialReason)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['denialReason'],
            message: 'Select a denial reason.',
          });
        }
      }
    });
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

export interface DecisionFormProps {
  action: DialogDecisionAction;
  claim: ClaimDetail;
  pending: boolean;
  errorMessage: string | null;
  conflict: boolean;
  onRefreshClaim: () => void;
  onCancel: () => void;
  onSubmit: (values: DecisionFormValues) => void;
}

export function DecisionForm({
  action,
  claim,
  pending,
  errorMessage,
  conflict,
  onRefreshClaim,
  onCancel,
  onSubmit,
}: DecisionFormProps) {
  const noteRequired = isNoteRequired(action);

  const defaultValues = useMemo<DecisionFormFields>(
    () => ({
      note: '',
      approvedAmount: action === 'APPROVE' ? String(claim.claimedAmount) : '',
      denialReason: '',
      newQueue: '',
    }),
    [action, claim.claimedAmount],
  );

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<DecisionFormFields>({
    resolver: zodResolver(buildDecisionSchema(action, claim)),
    defaultValues,
    mode: 'onTouched',
    reValidateMode: 'onChange',
  });

  const queueOptions = QUEUES.filter((queue) => queue !== claim.queue);

  const noteId = `decision-${action}-note`;
  const noteErrorId = `${noteId}-error`;
  const amountId = `decision-${action}-amount`;
  const amountErrorId = `${amountId}-error`;
  const queueId = `decision-${action}-queue`;
  const queueErrorId = `${queueId}-error`;
  const reasonId = `decision-${action}-reason`;
  const reasonErrorId = `${reasonId}-error`;

  const submitForm = handleSubmit((values) => {
    const result: DecisionFormValues = {};
    const note = values.note.trim();

    if (note.length > 0) {
      result.note = note;
    }
    if (action === 'DENY') {
      result.denialReason = values.denialReason as DenialReason;
    }
    if (action === 'APPROVE') {
      result.approvedAmount = Number(values.approvedAmount.trim());
    }
    if (action === 'REROUTE') {
      result.newQueue = values.newQueue as Queue;
    }

    onSubmit(result);
  });

  return (
    <form onSubmit={submitForm} noValidate className="flex flex-1 flex-col gap-4">
      {action === 'REROUTE' ? (
        <div className="space-y-2">
          <Label htmlFor={queueId}>New queue</Label>
          <Controller
            control={control}
            name="newQueue"
            render={({ field }) => (
              <Select
                value={field.value.length > 0 ? field.value : null}
                onValueChange={(value) => {
                  field.onChange(typeof value === 'string' ? value : '');
                }}
              >
                <SelectTrigger
                  id={queueId}
                  ref={field.ref}
                  aria-invalid={errors.newQueue ? true : undefined}
                  aria-describedby={errors.newQueue ? queueErrorId : undefined}
                  className="min-h-11 w-full md:min-h-8"
                >
                  <SelectValue placeholder="Select a queue">
                    {(value: unknown) =>
                      typeof value === 'string' && value in QUEUE_LABELS
                        ? QUEUE_LABELS[value as Queue]
                        : 'Select a queue'
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {queueOptions.map((queue) => (
                    <SelectItem key={queue} value={queue}>
                      {QUEUE_LABELS[queue]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldError id={queueErrorId} message={errors.newQueue?.message} />
        </div>
      ) : null}

      {action === 'APPROVE' ? (
        <div className="space-y-2">
          <Label htmlFor={amountId}>Approved amount (USD)</Label>
          <Input
            id={amountId}
            type="number"
            inputMode="numeric"
            min={1}
            max={claim.claimedAmount}
            step={1}
            aria-invalid={errors.approvedAmount ? true : undefined}
            aria-describedby={errors.approvedAmount ? amountErrorId : undefined}
            className="min-h-11 md:min-h-8"
            {...register('approvedAmount')}
          />
          <p className="text-xs text-muted-foreground">
            Claimed amount: <span className="tabular-nums">{formatMoney(claim.claimedAmount)}</span>
          </p>
          <FieldError id={amountErrorId} message={errors.approvedAmount?.message} />
        </div>
      ) : null}

      {action === 'DENY' ? (
        <div className="space-y-2">
          <Label htmlFor={reasonId}>Denial reason</Label>
          <Controller
            control={control}
            name="denialReason"
            render={({ field }) => (
              <Select
                value={field.value.length > 0 ? field.value : null}
                onValueChange={(value) => {
                  field.onChange(typeof value === 'string' ? value : '');
                }}
              >
                <SelectTrigger
                  id={reasonId}
                  ref={field.ref}
                  aria-invalid={errors.denialReason ? true : undefined}
                  aria-describedby={errors.denialReason ? reasonErrorId : undefined}
                  className="min-h-11 w-full md:min-h-8"
                >
                  <SelectValue placeholder="Select a reason">
                    {(value: unknown) =>
                      typeof value === 'string' && value in DENIAL_REASON_LABELS
                        ? DENIAL_REASON_LABELS[value as DenialReason]
                        : 'Select a reason'
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {DENIAL_REASONS.map((reason) => (
                    <SelectItem key={reason} value={reason}>
                      {DENIAL_REASON_LABELS[reason]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldError id={reasonErrorId} message={errors.denialReason?.message} />
        </div>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor={noteId}>{noteRequired ? 'Note' : 'Note (optional)'}</Label>
        <Textarea
          id={noteId}
          rows={3}
          maxLength={NOTE_MAX_LENGTH}
          placeholder={NOTE_PLACEHOLDERS[action]}
          aria-invalid={errors.note ? true : undefined}
          aria-describedby={errors.note ? noteErrorId : undefined}
          className="min-h-24"
          {...register('note')}
        />
        <FieldError id={noteErrorId} message={errors.note?.message} />
      </div>

      {conflict ? (
        <div
          role="alert"
          className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <p>This claim was updated by someone else. Refresh to see the latest version.</p>
          <Button
            type="button"
            variant="outline"
            onClick={onRefreshClaim}
            disabled={pending}
            className="min-h-11 md:min-h-8"
          >
            Refresh claim
          </Button>
        </div>
      ) : errorMessage ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {errorMessage}
        </p>
      ) : null}

      <div className="mt-auto flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={pending}
          className="min-h-11 md:min-h-8"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant={action === 'DENY' ? 'destructive' : 'default'}
          disabled={pending}
          className={cn('min-h-11 md:min-h-8')}
        >
          {pending ? (
            <>
              <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              Saving...
            </>
          ) : (
            SUBMIT_LABELS[action]
          )}
        </Button>
      </div>
    </form>
  );
}
