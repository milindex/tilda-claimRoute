'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { MoneyText } from '@/components/shared/MoneyText';
import { DENIAL_REASON_LABELS, QUEUE_LABELS, STATUS_LABELS } from '@/domain/constants';
import type { AuditAction, AuditEntry } from '@/domain/types';
import { cn } from '@/lib/cn';
import { formatDateTime, getServiceErrorMessage } from '@/lib/format';
import { useAuditQuery } from './useAuditQuery';

const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  CLAIM_OPENED: 'Claim opened',
  ROUTED: 'Routed',
  REVIEW_STARTED: 'Review started',
  INFO_REQUESTED: 'Information requested',
  INFO_RECEIVED: 'Information received',
  REROUTED: 'Rerouted',
  APPROVED: 'Approved',
  DENIED: 'Denied',
  NOTE_ADDED: 'Note added',
};

function getStatusChangeLabel(entry: AuditEntry): string | null {
  if (entry.action === 'CLAIM_OPENED') {
    return entry.toStatus ? `Opened: ${STATUS_LABELS[entry.toStatus]}` : 'Opened';
  }
  if (entry.fromStatus && entry.toStatus && entry.fromStatus !== entry.toStatus) {
    return `${STATUS_LABELS[entry.fromStatus]} → ${STATUS_LABELS[entry.toStatus]}`;
  }
  return null;
}

function getQueueChangeLabel(entry: AuditEntry): string | null {
  if (entry.fromQueue && entry.toQueue && entry.fromQueue !== entry.toQueue) {
    return `${QUEUE_LABELS[entry.fromQueue]} → ${QUEUE_LABELS[entry.toQueue]}`;
  }
  if (!entry.fromQueue && entry.toQueue) {
    return entry.action === 'ROUTED'
      ? `Routed to ${QUEUE_LABELS[entry.toQueue]}`
      : `Queue: ${QUEUE_LABELS[entry.toQueue]}`;
  }
  return null;
}

function AuditTimelineSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <span className="sr-only">Loading decision history</span>
      <div aria-hidden="true" className="space-y-4">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="space-y-2 border-l-2 border-border pl-4">
            <Skeleton className="h-4 w-32 motion-reduce:animate-none" />
            <Skeleton className="h-3 w-40 motion-reduce:animate-none" />
            <Skeleton className="h-3 w-full max-w-sm motion-reduce:animate-none" />
          </div>
        ))}
      </div>
    </div>
  );
}

export interface AuditTimelineProps {
  claimId: string;
  className?: string;
}

export function AuditTimeline({ claimId, className }: AuditTimelineProps) {
  const { data: audit, isPending, isError, error, refetch } = useAuditQuery(claimId);

  const entries = audit
    ? [...audit].sort((left, right) => {
        if (right.sequence !== left.sequence) {
          return right.sequence - left.sequence;
        }
        return right.id.localeCompare(left.id);
      })
    : [];

  return (
    <section
      aria-labelledby="audit-heading"
      className={cn('min-w-0 rounded-xl border border-border bg-card p-4 md:p-6', className)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="audit-heading" className="text-xl font-semibold text-foreground">
          Decision history
        </h2>
        <p className="text-xs text-muted-foreground">Newest first</p>
      </div>

      <div className="mt-4">
        {isPending ? (
          <AuditTimelineSkeleton />
        ) : isError ? (
          <div role="alert" className="space-y-3">
            <p className="text-sm text-muted-foreground">{getServiceErrorMessage(error)}</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void refetch();
              }}
              className="min-h-11 md:min-h-8"
            >
              Retry
            </Button>
          </div>
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">No decisions recorded yet.</p>
        ) : (
          <ol aria-label="Decision history" className="space-y-5">
            {entries.map((entry) => {
              const statusChange = getStatusChangeLabel(entry);
              const queueChange = getQueueChangeLabel(entry);
              const isPending = entry.pending === true;
              const valueClass = isPending ? 'text-muted-foreground' : 'text-foreground';

              return (
                <li
                  key={entry.id}
                  aria-busy={isPending || undefined}
                  className={cn(
                    'relative space-y-2 border-l-2 border-border pl-4 motion-safe:animate-[timeline-in_200ms_ease-out]',
                    isPending && 'text-muted-foreground',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="absolute -left-[5px] top-1.5 size-2 rounded-full bg-muted-foreground"
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={cn(
                          'text-sm font-semibold',
                          isPending ? 'text-muted-foreground' : 'text-foreground',
                        )}
                      >
                        {AUDIT_ACTION_LABELS[entry.action]}
                      </h3>
                      {isPending ? (
                        <Badge variant="outline" className="text-muted-foreground">
                          Saving...
                        </Badge>
                      ) : null}
                    </div>
                    <time dateTime={entry.at} className="text-xs text-muted-foreground">
                      {formatDateTime(entry.at)}
                    </time>
                  </div>

                  {statusChange || queueChange ? (
                    <dl className="space-y-1 text-sm">
                      {statusChange ? (
                        <div className="flex flex-wrap gap-x-2">
                          <dt className="text-muted-foreground">Status</dt>
                          <dd className={valueClass}>{statusChange}</dd>
                        </div>
                      ) : null}
                      {queueChange ? (
                        <div className="flex flex-wrap gap-x-2">
                          <dt className="text-muted-foreground">Queue</dt>
                          <dd className={valueClass}>{queueChange}</dd>
                        </div>
                      ) : null}
                    </dl>
                  ) : null}

                  {entry.note ? (
                    <p
                      className={cn(
                        'whitespace-pre-line break-words text-sm leading-relaxed',
                        valueClass,
                      )}
                    >
                      {entry.note}
                    </p>
                  ) : null}

                  {entry.approvedAmount !== null || entry.denialReason !== null ? (
                    <dl className="space-y-1 text-sm">
                      {entry.approvedAmount !== null ? (
                        <div className="flex flex-wrap gap-x-2">
                          <dt className="text-muted-foreground">Approved amount</dt>
                          <dd className={cn('font-medium', valueClass)}>
                            <MoneyText amount={entry.approvedAmount} />
                          </dd>
                        </div>
                      ) : null}
                      {entry.denialReason !== null ? (
                        <div className="flex flex-wrap gap-x-2">
                          <dt className="text-muted-foreground">Denial reason</dt>
                          <dd className={valueClass}>{DENIAL_REASON_LABELS[entry.denialReason]}</dd>
                        </div>
                      ) : null}
                    </dl>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
