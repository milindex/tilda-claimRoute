import { Badge } from '@/components/ui/badge';
import { QueueBadge } from '@/components/shared/QueueBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import type { ClaimType } from '@/domain/types';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime } from '@/lib/format';
import type { ClaimDetail } from '@/services/claimService';

const CLAIM_TYPE_LABELS: Record<ClaimType, string> = {
  AUTO: 'Auto',
  PROPERTY: 'Property',
};

export interface ClaimHeaderProps {
  claim: ClaimDetail;
  className?: string;
}

export function ClaimHeader({ claim, className }: ClaimHeaderProps) {
  return (
    <section
      aria-labelledby="claim-heading"
      className={cn('min-w-0 rounded-xl border border-border bg-card p-4 md:p-6', className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1
          id="claim-heading"
          tabIndex={-1}
          className="rounded-md text-[28px] font-semibold leading-tight tracking-[-0.01em] tabular-nums text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {claim.id}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={claim.status} />
          <QueueBadge queue={claim.queue} />
          <Badge variant="outline">Simulated</Badge>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <div className="min-w-0 space-y-1">
          <dt className="text-xs font-medium text-muted-foreground">Claimant</dt>
          <dd className="break-words font-medium text-foreground">{claim.claimantName}</dd>
        </div>
        <div className="min-w-0 space-y-1">
          <dt className="text-xs font-medium text-muted-foreground">Policy</dt>
          <dd className="break-words tabular-nums text-foreground">{claim.policyId}</dd>
        </div>
        <div className="min-w-0 space-y-1">
          <dt className="text-xs font-medium text-muted-foreground">Claim type</dt>
          <dd className="text-foreground">{CLAIM_TYPE_LABELS[claim.type]}</dd>
        </div>
        <div className="min-w-0 space-y-1">
          <dt className="text-xs font-medium text-muted-foreground">Incident date</dt>
          <dd className="tabular-nums text-foreground">
            <time dateTime={claim.incidentDate}>{formatDate(claim.incidentDate)}</time>
          </dd>
        </div>
        <div className="min-w-0 space-y-1">
          <dt className="text-xs font-medium text-muted-foreground">Reported</dt>
          <dd className="tabular-nums text-foreground">
            <time dateTime={claim.reportedAt}>{formatDateTime(claim.reportedAt)}</time>
          </dd>
        </div>
      </dl>
    </section>
  );
}
