'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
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
import { cn } from '@/lib/cn';
import { getServiceErrorMessage } from '@/lib/format';
import { claimService } from '@/services/claimService';

const TYPE_OPTIONS = [
  { value: 'AUTO', label: 'Auto' },
  { value: 'PROPERTY', label: 'Property' },
] as const;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const createClaimSchema = z.object({
  claimantName: z
    .string()
    .trim()
    .min(2, "Enter the claimant's name (2 to 100 characters).")
    .max(100, "Enter the claimant's name (2 to 100 characters)."),
  policyId: z
    .string()
    .trim()
    .regex(/^POL-\d{6}$/i, 'Policy ID must look like POL-123456.'),
  type: z.enum(['AUTO', 'PROPERTY']),
  policyStartDate: z.string().trim().refine(isValidIsoDate, 'Enter a valid policy start date.'),
  incidentDate: z
    .string()
    .trim()
    .refine(isValidIsoDate, 'Enter a valid incident date.')
    .refine((value) => value <= todayIso(), 'Incident date cannot be in the future.'),
  claimedAmount: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Enter the claimed amount as a whole number of dollars.')
    .refine(
      (value) => Number(value) > 0 && Number(value) <= 10_000_000,
      'Enter a claimed amount between $1 and $10,000,000.',
    ),
  description: z
    .string()
    .trim()
    .min(10, 'Enter a description of 10 to 1000 characters.')
    .max(1000, 'Enter a description of 10 to 1000 characters.'),
  injuryIndicated: z.boolean(),
});

type CreateClaimFormValues = z.infer<typeof createClaimSchema>;

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-danger">
      {message}
    </p>
  );
}

/** Form for registering a new OPEN claim through the claim service (AGENT.md extension). */
export function NewClaimForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const today = useMemo(() => todayIso(), []);
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<CreateClaimFormValues>({
    resolver: zodResolver(createClaimSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      claimantName: '',
      policyId: '',
      type: 'AUTO',
      policyStartDate: '2025-01-01',
      incidentDate: today,
      claimedAmount: '',
      description: '',
      injuryIndicated: false,
    },
  });

  const mutation = useMutation({
    mutationFn: (values: CreateClaimFormValues) =>
      claimService.createClaim({
        claimantName: values.claimantName,
        policyId: values.policyId.toUpperCase(),
        type: values.type,
        policyStartDate: values.policyStartDate,
        incidentDate: values.incidentDate,
        claimedAmount: Number(values.claimedAmount),
        description: values.description,
        injuryIndicated: values.injuryIndicated,
      }),
    onSuccess: async (claim) => {
      queryClient.setQueryData(['claim', claim.id], claim);
      toast.success(`Claim ${claim.id} registered.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['claims'] }),
        queryClient.invalidateQueries({ queryKey: ['audit'] }),
      ]);
      router.push(`/claims/${claim.id}`);
    },
  });

  const onSubmit = handleSubmit((values) => {
    setSubmitted(true);
    mutation.mutate(values);
  });

  const isPending = mutation.isPending;
  const errorFor = (field: keyof CreateClaimFormValues) =>
    submitted || errors[field] ? errors[field]?.message : undefined;
  const invalid = (field: keyof CreateClaimFormValues) => (errors[field] ? true : undefined);

  return (
    <section aria-labelledby="register-claim-heading" className="mx-auto max-w-3xl space-y-6">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-2 text-sm">
          <li>
            <Link
              href="/queue"
              className="rounded-md text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Queue
            </Link>
          </li>
          <li aria-hidden="true" className="text-muted-foreground">
            /
          </li>
          <li className="font-medium text-foreground">
            <span aria-current="page">Register claim</span>
          </li>
        </ol>
      </nav>

      <header className="space-y-1">
        <h1
          id="register-claim-heading"
          className="text-[28px] font-semibold leading-tight tracking-[-0.01em] text-foreground"
        >
          Register claim
        </h1>
        <p className="text-sm text-muted-foreground">
          Create a new OPEN claim. Routing, flags, reserve, and audit entries are generated by the
          claims service.
        </p>
      </header>

      <form
        noValidate
        onSubmit={onSubmit}
        className="space-y-6 rounded-xl border border-border bg-card p-4 md:p-6"
      >
        {mutation.isError ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {getServiceErrorMessage(mutation.error)}
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="claimant-name">Claimant name</Label>
            <Input
              id="claimant-name"
              autoComplete="off"
              maxLength={100}
              aria-invalid={invalid('claimantName')}
              aria-describedby={errors.claimantName ? 'claimant-name-error' : undefined}
              className="min-h-11 md:min-h-10"
              {...register('claimantName')}
            />
            <FieldError id="claimant-name-error" message={errorFor('claimantName')} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="policy-id">Policy ID</Label>
            <Input
              id="policy-id"
              placeholder="POL-123456"
              autoComplete="off"
              maxLength={10}
              aria-invalid={invalid('policyId')}
              aria-describedby={
                errors.policyId ? 'policy-id-error policy-id-hint' : 'policy-id-hint'
              }
              className="min-h-11 uppercase md:min-h-10"
              {...register('policyId')}
            />
            <p id="policy-id-hint" className="text-xs text-muted-foreground">
              Existing policy IDs reuse the policy record and start date.
            </p>
            <FieldError id="policy-id-error" message={errorFor('policyId')} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="claim-type">Claim type</Label>
            <Controller
              name="type"
              control={control}
              render={({ field }) => (
                <Select
                  items={TYPE_OPTIONS}
                  value={field.value}
                  onValueChange={(next) => {
                    if (next === 'AUTO' || next === 'PROPERTY') field.onChange(next);
                  }}
                >
                  <SelectTrigger
                    id="claim-type"
                    aria-label="Claim type"
                    className="min-h-11 w-full md:min-h-10"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TYPE_OPTIONS.map((option) => (
                      <SelectItem
                        key={option.value}
                        value={option.value}
                        className="min-h-11 md:min-h-8"
                      >
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="policy-start-date">Policy start date</Label>
            <Input
              id="policy-start-date"
              type="date"
              aria-invalid={invalid('policyStartDate')}
              aria-describedby={
                errors.policyStartDate
                  ? 'policy-start-date-error policy-start-date-hint'
                  : 'policy-start-date-hint'
              }
              className="min-h-11 md:min-h-10"
              {...register('policyStartDate')}
            />
            <p id="policy-start-date-hint" className="text-xs text-muted-foreground">
              Used when creating a new policy record.
            </p>
            <FieldError id="policy-start-date-error" message={errorFor('policyStartDate')} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="incident-date">Incident date</Label>
            <Input
              id="incident-date"
              type="date"
              max={today}
              aria-invalid={invalid('incidentDate')}
              aria-describedby={errors.incidentDate ? 'incident-date-error' : undefined}
              className="min-h-11 md:min-h-10"
              {...register('incidentDate')}
            />
            <FieldError id="incident-date-error" message={errorFor('incidentDate')} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="claimed-amount">Claimed amount (USD)</Label>
            <Input
              id="claimed-amount"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              aria-invalid={invalid('claimedAmount')}
              aria-describedby={errors.claimedAmount ? 'claimed-amount-error' : undefined}
              className="min-h-11 tabular-nums md:min-h-10"
              {...register('claimedAmount')}
            />
            <FieldError id="claimed-amount-error" message={errorFor('claimedAmount')} />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            rows={4}
            maxLength={1000}
            aria-invalid={invalid('description')}
            aria-describedby={errors.description ? 'description-error' : undefined}
            {...register('description')}
          />
          <FieldError id="description-error" message={errorFor('description')} />
        </div>

        <div className="flex items-start gap-2">
          <input
            id="injury-indicated"
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 rounded border-input accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            {...register('injuryIndicated')}
          />
          <div className="space-y-1">
            <Label htmlFor="injury-indicated">Injury indicated</Label>
            <p className="text-xs text-muted-foreground">
              Tick if the claim states that someone was injured.
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link
            href="/queue"
            className={cn(buttonVariants({ variant: 'outline' }), 'min-h-11 md:min-h-8')}
            aria-disabled={isPending || undefined}
            onClick={(event) => {
              if (isPending) event.preventDefault();
            }}
          >
            Cancel
          </Link>
          <Button
            type="submit"
            disabled={isPending}
            aria-busy={isPending}
            className="min-h-11 md:min-h-8"
          >
            {isPending ? (
              <Loader2
                aria-hidden="true"
                className="size-4 animate-spin motion-reduce:animate-none"
              />
            ) : null}
            {isPending ? 'Registering...' : 'Register claim'}
          </Button>
        </div>
      </form>
    </section>
  );
}
