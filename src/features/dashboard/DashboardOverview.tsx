'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { QUEUE_LABELS, STATUS_LABELS } from '@/domain/constants';
import { summarise } from '@/domain/selectors';
import { CLAIM_STATUSES, QUEUES } from '@/domain/types';
import { cn } from '@/lib/cn';
import { formatAgeDays, formatMoney, getServiceErrorMessage } from '@/lib/format';
import { claimService } from '@/services/claimService';

type QueueSummary = ReturnType<typeof summarise>;

const ACTION_LINK_CLASSES = 'min-h-11 md:min-h-8';

function DashboardHeader() {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.01em] text-foreground">
            Dashboard
          </h1>
        </div>
        <p className="text-sm text-muted-foreground">Overview of the simulated claims queue.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/queue"
          className={cn(buttonVariants({ variant: 'default' }), ACTION_LINK_CLASSES)}
        >
          Open claims queue
        </Link>
        <Link
          href="/claims/new"
          className={cn(buttonVariants({ variant: 'outline' }), ACTION_LINK_CLASSES)}
        >
          Register claim
        </Link>
        <Link
          href="/reports"
          className={cn(buttonVariants({ variant: 'outline' }), ACTION_LINK_CLASSES)}
        >
          View reports
        </Link>
      </div>
    </header>
  );
}

function SummaryLine({ summary }: { summary: QueueSummary }) {
  const openClaims =
    summary.byStatus.OPEN + summary.byStatus.IN_REVIEW + summary.byStatus.INFO_REQUESTED;

  const items = [
    { label: 'Open claims', value: openClaims.toString() },
    { label: 'Open reserve', value: formatMoney(summary.openReserve) },
    { label: 'Investigation review', value: summary.byQueue.INVESTIGATE.toString() },
    {
      label: 'Oldest open',
      value: summary.oldestOpenAgeDays === null ? 'None' : formatAgeDays(summary.oldestOpenAgeDays),
    },
  ];

  return (
    <section aria-label="Queue summary">
      <dl className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card md:grid-cols-4">
        {items.map((item, index) => (
          <div
            key={item.label}
            className={cn(
              'flex flex-col gap-1 px-4 py-4 md:px-6',
              index % 2 === 1 && 'border-l border-border',
              index >= 2 && 'border-t border-border md:border-t-0',
              index === 2 && 'md:border-l md:border-border',
            )}
          >
            <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
            <dd className="text-[28px] font-semibold leading-tight tracking-[-0.01em] tabular-nums text-foreground">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function BreakdownPanel({
  headingId,
  title,
  caption,
  rows,
}: {
  headingId: string;
  title: string;
  caption: string;
  rows: { key: string; label: string; count: number }[];
}) {
  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl border border-border bg-card p-4 md:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className="text-base font-semibold text-foreground">
          {title}
        </h2>
        <p className="text-xs text-muted-foreground">{caption}</p>
      </div>
      <ul className="mt-3 divide-y divide-border">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center justify-between gap-4 py-2 text-sm">
            <span className="text-foreground">{row.label}</span>
            <span className="font-medium tabular-nums text-foreground">{row.count}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DashboardLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading claims</span>
      <div aria-hidden="true" className="space-y-6">
        <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card md:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="space-y-2 border-border px-4 py-4 md:px-6">
              <Skeleton className="h-3 w-24 motion-reduce:animate-none" />
              <Skeleton className="h-8 w-28 motion-reduce:animate-none" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((panel) => (
            <div
              key={panel}
              className="space-y-4 rounded-xl border border-border bg-card p-4 md:p-6"
            >
              <Skeleton className="h-4 w-32 motion-reduce:animate-none" />
              <div className="space-y-3">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="flex items-center justify-between gap-4">
                    <Skeleton className="h-4 w-32 motion-reduce:animate-none" />
                    <Skeleton className="h-4 w-10 motion-reduce:animate-none" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DashboardOverview() {
  const {
    data: claims,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['claims'],
    queryFn: () => claimService.listClaims(),
    staleTime: 30_000,
  });

  const summary = useMemo(() => (claims ? summarise(claims, new Date()) : null), [claims]);

  return (
    <div className="space-y-6">
      <DashboardHeader />

      {isPending ? (
        <DashboardLoading />
      ) : isError ? (
        <ErrorState
          title="Could not load claims"
          message={getServiceErrorMessage(error)}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : summary && claims ? (
        <>
          <SummaryLine summary={summary} />
          {claims.length === 0 ? (
            <EmptyState
              title="No claims in the queue."
              description="There are no claims in the simulated dataset yet."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              <BreakdownPanel
                headingId="dashboard-queue-heading"
                title="Claims by queue"
                caption="Current routing assignment"
                rows={QUEUES.map((queue) => ({
                  key: queue,
                  label: QUEUE_LABELS[queue],
                  count: summary.byQueue[queue],
                }))}
              />
              <BreakdownPanel
                headingId="dashboard-status-heading"
                title="Claims by status"
                caption="Current lifecycle stage"
                rows={CLAIM_STATUSES.map((status) => ({
                  key: status,
                  label: STATUS_LABELS[status],
                  count: summary.byStatus[status],
                }))}
              />
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
