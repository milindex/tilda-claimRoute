'use client';

import { memo } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { FlagBadge } from '@/components/shared/FlagBadge';
import { MoneyText } from '@/components/shared/MoneyText';
import { QueueBadge } from '@/components/shared/QueueBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ageInDays } from '@/domain/selectors';
import { formatAgeDays } from '@/lib/format';
import type { ClaimListItem } from '@/services/claimService';

export interface QueueCardListProps {
  claims: ClaimListItem[];
  now: Date;
}

export interface QueueCardItemProps {
  claim: ClaimListItem;
  now: Date;
}

/** Memoised card row so cards keep their identity while the page slice is unchanged. */
export const QueueCardItem = memo(function QueueCardItem({ claim, now }: QueueCardItemProps) {
  return (
    <li>
      <Card className="relative gap-4 p-4 focus-within:shadow-[inset_2px_0_0_var(--accent)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/claims/${claim.id}`}
                data-row-link
                aria-label={`Open claim ${claim.id} for ${claim.claimantName}`}
                className="rounded text-sm font-semibold text-foreground underline-offset-4 outline-none after:absolute after:inset-0 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out"
              >
                {claim.id}
              </Link>
              <Badge variant="outline">Simulated</Badge>
            </div>
            <p className="text-sm text-muted-foreground">{claim.claimantName}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <MoneyText amount={claim.claimedAmount} className="text-base font-semibold" />
            <span className="text-xs tabular-nums text-muted-foreground">
              {formatAgeDays(ageInDays(claim.reportedAt, now))}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <QueueBadge queue={claim.queue} />
          <StatusBadge status={claim.status} />
        </div>

        {claim.flags.length > 0 ? (
          <ul aria-label="Flags" className="flex flex-wrap items-center gap-2">
            {claim.flags.map((flag) => (
              <li key={flag.code}>
                <FlagBadge flag={flag} />
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </li>
  );
});

/** Card view of the queue for viewports below 768px. */
export function QueueCardList({ claims, now }: QueueCardListProps) {
  return (
    <ul className="grid gap-3">
      {claims.map((claim) => (
        <QueueCardItem key={claim.id} claim={claim} now={now} />
      ))}
    </ul>
  );
}
