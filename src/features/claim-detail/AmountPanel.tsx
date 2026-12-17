import { MoneyText } from '@/components/shared/MoneyText';
import type { ClaimStatus } from '@/domain/types';
import { cn } from '@/lib/cn';
import type { ClaimDetail } from '@/services/claimService';

const RESERVE_EXPLANATIONS: Record<ClaimStatus, string> = {
  OPEN: 'Reserve equals the claimed amount while the claim is open.',
  IN_REVIEW: 'Reserve equals the claimed amount while the claim is open.',
  INFO_REQUESTED: 'Reserve equals the claimed amount while the claim is open.',
  APPROVED: 'Reserve equals the approved amount.',
  DENIED: 'Reserve has been released because the claim was denied.',
};

export interface AmountPanelProps {
  claim: ClaimDetail;
  className?: string;
}

export function AmountPanel({ claim, className }: AmountPanelProps) {
  const showApprovedAmount = claim.status === 'APPROVED' && claim.approvedAmount !== null;

  return (
    <section
      aria-labelledby="amounts-heading"
      className={cn('min-w-0 rounded-xl border border-border bg-card p-4 md:p-6', className)}
    >
      <h2 id="amounts-heading" className="text-xl font-semibold text-foreground">
        Amounts
      </h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <dt className="text-muted-foreground">Claimed amount</dt>
          <dd className="font-medium text-foreground">
            <MoneyText amount={claim.claimedAmount} />
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <dt className="text-muted-foreground">Reserve amount</dt>
          <dd className="font-medium text-foreground">
            <MoneyText amount={claim.reserveAmount} />
          </dd>
        </div>
        {showApprovedAmount && claim.approvedAmount !== null ? (
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <dt className="text-muted-foreground">Approved amount</dt>
            <dd className="font-medium text-foreground">
              <MoneyText amount={claim.approvedAmount} />
            </dd>
          </div>
        ) : null}
      </dl>
      <p className="mt-4 text-sm text-muted-foreground">{RESERVE_EXPLANATIONS[claim.status]}</p>
    </section>
  );
}
