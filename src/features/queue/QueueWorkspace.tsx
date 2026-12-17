'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorState } from '@/components/shared/ErrorState';
import { LoadingState } from '@/components/shared/LoadingState';
import { PAGE_SIZE } from '@/domain/constants';
import { paginate } from '@/domain/paginate';
import {
  filterClaims,
  sortClaims,
  summarise,
  type QueueFilters,
  type SortField,
  type SortState,
} from '@/domain/selectors';
import {
  CLAIM_STATUSES,
  CLAIM_TYPES,
  FLAG_CODES,
  QUEUES,
  type ClaimStatus,
  type ClaimType,
  type FlagCode,
  type Queue,
} from '@/domain/types';
import { useMediaQuery } from '@/features/shared/useMediaQuery';
import { getServiceErrorMessage } from '@/lib/format';
import { Pagination } from './Pagination';
import { QueueCardList } from './QueueCardList';
import { QueueTable } from './QueueTable';
import { QueueToolbar } from './QueueToolbar';
import { SummaryStrip } from './SummaryStrip';
import { defaultSortDirection } from './queueOptions';
import { useClaimsQuery } from './useClaimsQuery';
import { useQueueSearch } from './useQueueSearch';
import { useQueueUrlState } from './useQueueUrlState';

function isAscending(direction: SortState['direction']): boolean {
  return direction === 'asc';
}

function selectedFromKey<T extends string>(key: string, allowed: readonly T[]): T[] {
  if (key.length === 0) return [];
  const selected = new Set(key.split(','));
  return allowed.filter((value) => selected.has(value));
}

/** Queue workspace container: data, URL state, and responsive table/card switch. */
export function QueueWorkspace() {
  const { data: claims, isPending, isError, error, refetch } = useClaimsQuery();
  const {
    state,
    updateState,
    setPage,
    clearFilters,
    hasActiveFilters: urlHasActiveFilters,
  } = useQueueUrlState();
  const isDesktop = useMediaQuery('(min-width: 768px)', true);
  const now = useMemo(() => new Date(), []);

  const handleCommitQ = useCallback(
    (nextQ: string) => {
      updateState((prev) => ({ ...prev, q: nextQ, page: 1 }));
    },
    [updateState],
  );

  const { searchText, deferredSearchText, setSearchText, clearSearch, resetSearch } =
    useQueueSearch(state.q, handleCommitQ);

  const statusKey = state.status.join(',');
  const queueKey = state.queue.join(',');
  const typeKey = state.type.join(',');
  const flagKey = state.flag.join(',');

  const filters = useMemo<QueueFilters>(
    () => ({
      q: deferredSearchText,
      status: selectedFromKey(statusKey, CLAIM_STATUSES),
      queue: selectedFromKey(queueKey, QUEUES),
      type: selectedFromKey(typeKey, CLAIM_TYPES),
      flag: selectedFromKey(flagKey, FLAG_CODES),
    }),
    [deferredSearchText, statusKey, queueKey, typeKey, flagKey],
  );

  const sort = useMemo<SortState>(
    () => ({ field: state.sort.field, direction: state.sort.direction }),
    [state.sort.field, state.sort.direction],
  );

  const summary = useMemo(() => (claims ? summarise(claims, now) : null), [claims, now]);

  const filteredClaims = useMemo(
    () => (claims ? filterClaims(claims, filters) : []),
    [claims, filters],
  );

  const sortedClaims = useMemo(
    () => sortClaims(filteredClaims, sort, now),
    [filteredClaims, sort, now],
  );

  // While a new search value has not been committed to the URL yet, show the first page.
  const requestedPage = searchText === state.q ? state.page : 1;

  const pageData = useMemo(
    () => paginate(sortedClaims, requestedPage, PAGE_SIZE),
    [sortedClaims, requestedPage],
  );

  const hasActiveFilters = urlHasActiveFilters || searchText !== '';

  // Keep the URL page canonical when the requested page is clamped or results shrink.
  useEffect(() => {
    if (isPending || isError || !claims) return;
    if (searchText !== state.q || deferredSearchText !== state.q) return;
    if (state.page === pageData.page) return;
    updateState((prev) => (prev.page === pageData.page ? prev : { ...prev, page: pageData.page }));
  }, [
    claims,
    deferredSearchText,
    isError,
    isPending,
    pageData.page,
    searchText,
    state.page,
    state.q,
    updateState,
  ]);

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

  const handleClearFilters = useCallback(() => {
    resetSearch();
    clearFilters();
  }, [resetSearch, clearFilters]);

  const total = claims?.length ?? 0;
  const filteredTotal = pageData.total;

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
            q={searchText}
            status={state.status}
            queue={state.queue}
            type={state.type}
            flag={state.flag}
            sort={sort}
            hasActiveFilters={hasActiveFilters}
            onQChange={setSearchText}
            onClearSearch={clearSearch}
            onStatusChange={handleStatusChange}
            onQueueChange={handleQueueChange}
            onTypeChange={handleTypeChange}
            onFlagChange={handleFlagChange}
            onSortFieldChange={handleSortFieldChange}
            onSortDirectionToggle={handleSortDirectionToggle}
            onClearFilters={handleClearFilters}
          />

          {total === 0 ? (
            <EmptyState
              title="No claims in the queue."
              description="There are no claims in the simulated dataset yet."
            />
          ) : filteredTotal === 0 ? (
            <EmptyState
              title="No claims match these filters."
              description="Try adjusting or clearing the filters to see more claims."
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClearFilters}
                  className="min-h-11 md:min-h-8"
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <>
              {isDesktop ? (
                <QueueTable
                  claims={pageData.items}
                  sort={sort}
                  now={now}
                  onSortField={handleTableSortField}
                />
              ) : (
                <QueueCardList claims={pageData.items} now={now} />
              )}
              <Pagination pageData={pageData} onPageChange={setPage} />
            </>
          )}
        </>
      )}
    </section>
  );
}
