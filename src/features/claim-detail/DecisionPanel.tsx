'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { STATUS_LABELS } from '@/domain/constants';
import { allowedActions } from '@/domain/lifecycle';
import type { Decision, DecisionAction } from '@/domain/types';
import { cn } from '@/lib/cn';
import { getServiceErrorMessage, isServiceError } from '@/lib/format';
import type { ClaimDetail } from '@/services/claimService';
import { DecisionForm, type DecisionFormValues, type DialogDecisionAction } from './DecisionForm';
import { useDecisionMutation } from './useDecisionMutation';

const ACTION_BUTTON_LABELS: Record<DecisionAction, string> = {
  START_REVIEW: 'Start review',
  REQUEST_INFO: 'Request information',
  RECEIVE_INFO: 'Mark information received',
  REROUTE: 'Reroute claim',
  APPROVE: 'Approve claim',
  DENY: 'Deny claim',
  ADD_NOTE: 'Add note',
};

const ACTION_VARIANTS: Record<DecisionAction, 'default' | 'outline' | 'destructive'> = {
  START_REVIEW: 'default',
  REQUEST_INFO: 'outline',
  RECEIVE_INFO: 'default',
  REROUTE: 'outline',
  APPROVE: 'default',
  DENY: 'destructive',
  ADD_NOTE: 'outline',
};

const DIALOG_TITLES: Record<DialogDecisionAction, string> = {
  REQUEST_INFO: 'Request information',
  RECEIVE_INFO: 'Mark information received',
  REROUTE: 'Reroute claim',
  APPROVE: 'Approve claim',
  DENY: 'Deny claim',
  ADD_NOTE: 'Add note',
};

const DIALOG_DESCRIPTIONS: Record<DialogDecisionAction, string> = {
  REQUEST_INFO: 'Ask the claimant for more information. The claim moves to Info requested.',
  RECEIVE_INFO: 'Move the claim back to In review.',
  REROUTE: 'Move this claim to a different queue and return it to Open.',
  APPROVE:
    'Record the approved amount. The claim will move to Approved and the reserve will match the approved amount.',
  DENY: 'Deny this claim with a reason and note. This closes the claim.',
  ADD_NOTE: 'Add a note to the audit trail without changing the status.',
};

const DIALOG_CONTENT_CLASSES =
  'max-sm:inset-0 max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:flex max-sm:flex-col max-sm:overflow-y-auto max-sm:rounded-none max-sm:content-start sm:max-w-md';

interface InlineError {
  conflict: boolean;
  message: string;
}

export interface DecisionPanelProps {
  claim: ClaimDetail;
  onDecisionSuccess: () => void;
  onRefreshClaim: () => void;
  className?: string;
}

export function DecisionPanel({
  claim,
  onDecisionSuccess,
  onRefreshClaim,
  className,
}: DecisionPanelProps) {
  const startReviewMutation = useDecisionMutation(claim.id);
  const decisionMutation = useDecisionMutation(claim.id);

  const [activeAction, setActiveAction] = useState<DialogDecisionAction | null>(null);
  const [dialogClaim, setDialogClaim] = useState<ClaimDetail | null>(null);
  const [submissionError, setSubmissionError] = useState<InlineError | null>(null);
  const [startReviewError, setStartReviewError] = useState<InlineError | null>(null);
  const focusHeadingOnCloseRef = useRef(false);

  const isTerminal = claim.status === 'APPROVED' || claim.status === 'DENIED';
  const actions = allowedActions(claim.status);

  useEffect(() => {
    if (activeAction === null && focusHeadingOnCloseRef.current) {
      focusHeadingOnCloseRef.current = false;
      onDecisionSuccess();
    }
  }, [activeAction, onDecisionSuccess]);

  function openDialog(action: DialogDecisionAction) {
    decisionMutation.reset();
    setSubmissionError(null);
    setStartReviewError(null);
    setDialogClaim(claim);
    setActiveAction(action);
  }

  function closeDialog() {
    if (decisionMutation.isPending) {
      return;
    }
    decisionMutation.reset();
    setActiveAction(null);
    setDialogClaim(null);
    setSubmissionError(null);
  }

  async function handleStartReview() {
    setStartReviewError(null);
    startReviewMutation.reset();
    try {
      await startReviewMutation.mutateAsync({
        action: 'START_REVIEW',
        claimId: claim.id,
        expectedVersion: claim.version,
      });
      onDecisionSuccess();
    } catch (error) {
      setStartReviewError({
        conflict: isServiceError(error) && error.code === 'VERSION_CONFLICT',
        message: getServiceErrorMessage(error),
      });
    }
  }

  async function handleDialogSubmit(values: DecisionFormValues) {
    if (!activeAction) {
      return;
    }

    setSubmissionError(null);
    decisionMutation.reset();

    const payload: Decision = {
      action: activeAction,
      claimId: claim.id,
      expectedVersion: claim.version,
    };
    if (values.note !== undefined) {
      payload.note = values.note;
    }
    if (activeAction === 'DENY' && values.denialReason !== undefined) {
      payload.denialReason = values.denialReason;
    }
    if (activeAction === 'APPROVE' && values.approvedAmount !== undefined) {
      payload.approvedAmount = values.approvedAmount;
    }
    if (activeAction === 'REROUTE' && values.newQueue !== undefined) {
      payload.newQueue = values.newQueue;
    }

    try {
      await decisionMutation.mutateAsync(payload);
      focusHeadingOnCloseRef.current = true;
      decisionMutation.reset();
      setActiveAction(null);
      setDialogClaim(null);
      setSubmissionError(null);
      setStartReviewError(null);
    } catch (error) {
      setSubmissionError({
        conflict: isServiceError(error) && error.code === 'VERSION_CONFLICT',
        message: getServiceErrorMessage(error),
      });
    }
  }

  const showTerminalMessage = isTerminal && activeAction === null;

  return (
    <section
      aria-labelledby="decision-heading"
      className={cn('min-w-0 rounded-xl border border-border bg-card p-4 md:p-6', className)}
    >
      <h2 id="decision-heading" className="text-xl font-semibold text-foreground">
        Decision
      </h2>

      {showTerminalMessage ? (
        <p className="mt-3 text-sm text-foreground">
          This claim is closed. Decision: {STATUS_LABELS[claim.status]}.
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">Choose the next step for this claim.</p>

          {startReviewError ? (
            startReviewError.conflict ? (
              <div
                role="alert"
                className="mt-4 space-y-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
              >
                <p>{startReviewError.message}</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setStartReviewError(null);
                    onRefreshClaim();
                  }}
                  className="min-h-11 md:min-h-8"
                >
                  Refresh claim
                </Button>
              </div>
            ) : (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
              >
                {startReviewError.message}
              </p>
            )
          ) : null}

          <div className="mt-4 flex flex-col gap-2">
            {actions.map((action) => {
              const label = ACTION_BUTTON_LABELS[action];
              const variant = ACTION_VARIANTS[action];

              if (action === 'START_REVIEW') {
                const pending = startReviewMutation.isPending;

                return (
                  <Button
                    key={action}
                    type="button"
                    variant={variant}
                    onClick={() => {
                      void handleStartReview();
                    }}
                    disabled={pending || decisionMutation.isPending}
                    className="min-h-11 w-full justify-center md:min-h-8"
                  >
                    {pending ? (
                      <>
                        <Loader2
                          aria-hidden="true"
                          className="animate-spin motion-reduce:animate-none"
                        />
                        Saving...
                      </>
                    ) : (
                      label
                    )}
                  </Button>
                );
              }

              return (
                <Button
                  key={action}
                  type="button"
                  variant={variant}
                  aria-haspopup="dialog"
                  onClick={() => openDialog(action)}
                  disabled={startReviewMutation.isPending || decisionMutation.isPending}
                  className="min-h-11 w-full justify-center md:min-h-8"
                >
                  {label}
                </Button>
              );
            })}
          </div>
        </>
      )}

      {activeAction !== null ? (
        <Dialog
          open={activeAction !== null}
          onOpenChange={(open) => {
            if (!open && !decisionMutation.isPending) {
              closeDialog();
            }
          }}
        >
          <DialogContent
            className={DIALOG_CONTENT_CLASSES}
            aria-busy={decisionMutation.isPending || undefined}
          >
            <DialogHeader>
              <DialogTitle>{DIALOG_TITLES[activeAction]}</DialogTitle>
              <DialogDescription>{DIALOG_DESCRIPTIONS[activeAction]}</DialogDescription>
            </DialogHeader>
            <DecisionForm
              key={activeAction}
              action={activeAction}
              claim={dialogClaim ?? claim}
              pending={decisionMutation.isPending}
              errorMessage={submissionError?.message ?? null}
              conflict={submissionError?.conflict ?? false}
              onRefreshClaim={onRefreshClaim}
              onCancel={closeDialog}
              onSubmit={(values) => {
                void handleDialogSubmit(values);
              }}
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </section>
  );
}
