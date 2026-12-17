'use client';

import { useCallback, useMemo } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/shared/ErrorState';
import { cn } from '@/lib/cn';
import { getServiceErrorMessage, isServiceError } from '@/lib/format';
import { AmountPanel } from './AmountPanel';
import { AssistantPanel } from './AssistantPanel';
import { AuditTimeline } from './AuditTimeline';
import { ClaimHeader } from './ClaimHeader';
import { DecisionPanel } from './DecisionPanel';
import { DocumentList } from './DocumentList';
import { FlagList } from './FlagList';
import { PriorityScore } from './PriorityScore';
import { RoutingReasons } from './RoutingReasons';
import { useClaimQuery } from './useClaimQuery';
import type { ClaimDetail as ClaimDetailData } from '@/services/claimService';

const PANEL_POSITIONS = {
  header: 'order-1 lg:order-none',
  amount: 'order-2 lg:order-none',
  priority: 'order-3 lg:order-none',
  flags: 'order-4 lg:order-none',
  routing: 'order-5 lg:order-none',
  assistant: 'order-6 lg:order-none',
  decision: 'order-7 lg:order-none',
  description: 'order-8 lg:order-none',
  documents: 'order-9 lg:order-none',
  audit: 'order-10 lg:order-none',
} as const;

export interface ClaimDetailProps {
  claimId: string;
  initialClaim: ClaimDetailData | null;
  simulateError: boolean;
}

function ClaimBreadcrumb({ claimId }: { claimId: string }) {
  return (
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
          <span aria-current="page">{claimId}</span>
        </li>
      </ol>
    </nav>
  );
}

function SkeletonPanel({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4 md:p-6">
      <Skeleton className="h-5 w-32 motion-reduce:animate-none" />
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton
          key={index}
          className={cn('h-4 motion-reduce:animate-none', index % 2 === 0 ? 'w-full' : 'w-2/3')}
        />
      ))}
    </div>
  );
}

function ClaimDetailSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading claim</span>
      <div aria-hidden="true" className="space-y-6">
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-12 motion-reduce:animate-none" />
          <Skeleton className="h-4 w-4 motion-reduce:animate-none" />
          <Skeleton className="h-4 w-32 motion-reduce:animate-none" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-6">
            <SkeletonPanel rows={4} />
            <SkeletonPanel rows={3} />
            <SkeletonPanel rows={4} />
            <SkeletonPanel rows={5} />
          </div>
          <div className="space-y-6">
            <SkeletonPanel rows={4} />
            <SkeletonPanel rows={3} />
            <SkeletonPanel rows={2} />
            <SkeletonPanel rows={5} />
            <SkeletonPanel rows={3} />
            <SkeletonPanel rows={5} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ClaimDetail({ claimId, initialClaim, simulateError }: ClaimDetailProps) {
  const {
    data: claim,
    isPending,
    isError,
    error,
    refetch,
  } = useClaimQuery(claimId, initialClaim, simulateError);

  const now = useMemo(() => new Date(), []);

  const handleDecisionSuccess = useCallback(() => {
    document.getElementById('claim-heading')?.focus();
  }, []);

  const handleRefreshClaim = useCallback(() => {
    void refetch();
  }, [refetch]);

  if (isError && isServiceError(error) && error.code === 'NOT_FOUND') {
    notFound();
  }

  if (isPending) {
    return <ClaimDetailSkeleton />;
  }

  if (isError || !claim) {
    return (
      <div className="space-y-6">
        <ClaimBreadcrumb claimId={claimId} />
        <ErrorState
          title="Could not load claim"
          message={getServiceErrorMessage(error)}
          onRetry={() => {
            void refetch();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ClaimBreadcrumb claimId={claim.id} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="contents min-w-0 lg:flex lg:flex-col lg:gap-6">
          <ClaimHeader claim={claim} className={PANEL_POSITIONS.header} />

          <section
            aria-labelledby="description-heading"
            className={cn(
              'min-w-0 rounded-xl border border-border bg-card p-4 md:p-6',
              PANEL_POSITIONS.description,
            )}
          >
            <h2 id="description-heading" className="text-xl font-semibold text-foreground">
              Description
            </h2>
            <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-foreground">
              {claim.description}
            </p>
          </section>

          <DocumentList
            documents={claim.documents}
            incidentDate={claim.incidentDate}
            className={PANEL_POSITIONS.documents}
          />

          <AuditTimeline claimId={claim.id} className={PANEL_POSITIONS.audit} />
        </div>

        <div className="contents min-w-0 lg:flex lg:flex-col lg:gap-6">
          <AmountPanel claim={claim} className={PANEL_POSITIONS.amount} />

          <PriorityScore claim={claim} now={now} className={PANEL_POSITIONS.priority} />

          <FlagList flags={claim.flags} className={PANEL_POSITIONS.flags} />

          <RoutingReasons
            queue={claim.queue}
            reasons={claim.routingReasons}
            className={PANEL_POSITIONS.routing}
          />

          <AssistantPanel claim={claim} className={PANEL_POSITIONS.assistant} />

          <DecisionPanel
            claim={claim}
            onDecisionSuccess={handleDecisionSuccess}
            onRefreshClaim={handleRefreshClaim}
            className={PANEL_POSITIONS.decision}
          />
        </div>
      </div>
    </div>
  );
}
