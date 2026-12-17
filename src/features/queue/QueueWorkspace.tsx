'use client';

import { useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { LoadingState } from '@/components/shared/LoadingState';
import {
  filterClaims,
  sortClaims,
  summarise,
  type QueueFilters,
  type SortField,
  type SortState,
} from '@/domain/selectors';
import type { ClaimStatus, ClaimType, FlagCode, Queue } from '@/domain/types';
import { useMediaQuery } from '@/features/shared/useMediaQuery';
import { getServiceErrorMessage } from '@/lib/format';
import { QueueCardList } from './QueueCardList';
import { QueueTable } from './QueueTable';
import { QueueToolbar } from './QueueToolbar';
import { SummaryStrip } from './SummaryStrip';
import { defaultSortDirection } from './queueOptions';
import { useClaimsQuery } from './useClaimsQuery';
import { useQueueUrlState } from './useQueueUrlState';

function isAscending(direction: SortState['direction']): boolean {
  return direction === 'asc';
}

/** Queue workspace container: data, URL state, and responsive table/card switch. */
export function QueueWorkspace() {
  const { data: claims, isPending, isError, error, refetch } = useClaimsQuery();
  const { state, updateState, clearFilters, hasActiveFilters } = useQueueUrlState();
  const isDesktop = useMediaQuery('(min-width: 768px)', true);
  const now = useMemo(() => new Date(), []);

  const filters = useMemo<QueueFilters>(
    () => ({
      q: state.q,
      status: state.status,
      queue: state.queue,
      type: state.type,
      flag: state.flag,
    }),
    [state],
  );

  const summary = useMemo(() => (claims ? summarise(claims, now) : null), [claims, now]);

  const sortedClaims = useMemo(() => {
    const filtered = filterClaims(claims ?? [], filters);
    return sortClaims(filtered, state.sort, now);
  }, [claims, filters, state.sort, now]);

  const total = claims?.length ?? 0;
  const shown = sortedClaims.length;

  const handleQChange = useCallback(
    (nextQ: string) => {
      updateState((prev) => ({ ...prev, q: nextQ }));
    },
    [updateState],
  );

  const handleStatusChange = useCallback(
    (next: ClaimStatus[]) => {
      updateState((prev) => ({ ...prev, status: next }));
    },
    [updateState],
  );

  const handleQueueChange = useCallback(
    (next: Queue[]) => {
      updateState((prev) => ({ ...prev, queue: next }));
    },
    [updateState],
  );

  const handleTypeChange = useCallback(
    (next: ClaimType[]) => {
      updateState((prev) => ({ ...prev, type: next }));
    },
    [updateState],
  );

  const handleFlagChange = useCallback(
    (next: FlagCode[]) => {
      updateState((prev) => ({ ...prev, flag: next }));
    },
    [updateState],
  );

  const handleSortFieldChange = useCallback(
    (field: SortField) => {
      updateState((prev) => ({
        ...prev,
        sort: { field, direction: defaultSortDirection(field) },
      }));
    },
    [updateState],
  );

  const handleSortDirectionToggle = useCallback(() => {
    updateState((prev) => ({
      ...prev,
      sort: {
        field: prev.sort.field,
        direction: isAscending(prev.sort.direction) ? 'desc' : 'asc',
      },
    }));
  }, [updateState]);

  const handleTableSortField = useCallback(
    (field: 'age' | 'amount' | 'priority') => {
      updateState((prev) => {
        if (prev.sort.field === field) {
          return {
            ...prev,
            sort: {
              field,
              direction: isAscending(prev.sort.direction) ? 'desc' : 'asc',
            },
          };
        }
        return {
          ...prev,
          sort: { field, direction: defaultSortDirection(field) },
        };
      });
    },
    [updateState],
  );

  return (
    <section aria-labelledby="queue-heading" className="space-y-6">
      <h1
        id="queue-heading"
        className="text-[28px] font-semibold leading-tight tracking-[-0.01em] text-foreground"
      >
        Claims queue
      </h1>

      {isPending ? (
        <>
          <SummaryStrip summary={null} isLoading />
          <LoadingState rows={6} label="Loading claims" />
        </>
      ) : isError ? (
        <ErrorState
          title="Could not load claims"
          message={getServiceErrorMessage(error)}
          onRetry={() => {
            void refetch();
          }}
        />
      ) : (
        <>
          <SummaryStrip summary={summary} />

          <QueueToolbar
            q={state.q}
            status={state.status}
            queue={state.queue}
            type={state.type}
            flag={state.flag}
            sort={state.sort}
            hasActiveFilters={hasActiveFilters}
            onQChange={handleQChange}
            onStatusChange={handleStatusChange}
            onQueueChange={handleQueueChange}
            onTypeChange={handleTypeChange}
            onFlagChange={handleFlagChange}
            onSortFieldChange={handleSortFieldChange}
            onSortDirectionToggle={handleSortDirectionToggle}
            onClearFilters={clearFilters}
          />

          <p aria-live="polite" className="text-sm tabular-nums text-muted-foreground">
            Showing {shown} of {total} claims
          </p>

          {total === 0 ? (
            <EmptyState
              title="No claims in the queue."
              description="There are no claims in the simulated dataset yet."
            />
          ) : shown === 0 ? (
            <EmptyState
              title="No claims match these filters."
              description="Try adjusting or clearing the filters to see more claims."
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={clearFilters}
                  className="min-h-11 md:min-h-8"
                >
                  Clear filters
                </Button>
              }
            />
          ) : isDesktop ? (
            <QueueTable
              claims={sortedClaims}
              sort={state.sort}
              now={now}
              onSortField={handleTableSortField}
            />
          ) : (
            <QueueCardList claims={sortedClaims} now={now} />
          )}
        </>
      )}
    </section>
  );
}
