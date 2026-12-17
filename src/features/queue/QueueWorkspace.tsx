'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Button, buttonVariants } from '@/components/ui/button';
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
import { buildLargeClaims } from '@/data/largeDataset';
import { useMediaQuery } from '@/features/shared/useMediaQuery';
import { cn } from '@/lib/cn';
import { getServiceErrorMessage } from '@/lib/format';
import type { ClaimListItem } from '@/services/claimService';
import { BulkActionDialogs, type BulkActionKind } from './BulkActionDialogs';
import { BulkActionsBar } from './BulkActionsBar';
import {
  applyBulkNote,
  applyBulkReroute,
  formatBulkResultMessage,
  type BulkActionResult,
} from './bulkActions';
import { Pagination } from './Pagination';
import { QueueCardList } from './QueueCardList';
import { QueueTable } from './QueueTable';
import { QueueToolbar } from './QueueToolbar';
import { SummaryStrip } from './SummaryStrip';
import { defaultSortDirection } from './queueOptions';
import { useClaimsQuery } from './useClaimsQuery';
import { useQueueSearch } from './useQueueSearch';
import { useQueueUrlState } from './useQueueUrlState';
import { useWorkerQuery } from './useWorkerQuery';

function isAscending(direction: SortState['direction']): boolean {
  return direction === 'asc';
}

const EMPTY_SELECTION: ReadonlySet<string> = new Set<string>();

function selectedFromKey<T extends string>(key: string, allowed: readonly T[]): T[] {
  if (key.length === 0) return [];
  const selected = new Set(key.split(','));
  return allowed.filter((value) => selected.has(value));
}

/** Queue workspace container: data, URL state, and responsive table/card switch. */
export function QueueWorkspace() {
  const { data: claims, isPending, isError, error, refetch } = useClaimsQuery();
  const queryClient = useQueryClient();
  const {
    state,
    updateState,
    setPage,
    clearFilters,
    hasActiveFilters: urlHasActiveFilters,
  } = useQueueUrlState();
  const searchParams = useSearchParams();
  const isLargeScale = searchParams.get('scale') === 'large';
  const isDesktop = useMediaQuery('(min-width: 768px)', true);
  const now = useMemo(() => new Date(), []);
  const [largeClaims, setLargeClaims] = useState<ClaimListItem[] | null>(null);
  const [bulkAction, setBulkAction] = useState<BulkActionKind | null>(null);
  const [bulkPending, setBulkPending] = useState(false);
  const [bulkResultMessage, setBulkResultMessage] = useState<string | null>(null);

  // `?scale=large` generates 20,000 claims once on the main thread after first paint so the
  // loading state can render before generation blocks the thread. Normal runs never do this.
  useEffect(() => {
    if (!isLargeScale || largeClaims !== null) return undefined;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const generated = buildLargeClaims();
      if (cancelled) return;
      setLargeClaims(generated);
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isLargeScale, largeClaims]);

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

  const workerQuery = useWorkerQuery({
    claims: largeClaims,
    filters,
    sort,
    page: requestedPage,
    now,
    enabled: isLargeScale && largeClaims !== null,
  });

  const largeSummary = useMemo(
    () => (largeClaims ? summarise(largeClaims, now) : null),
    [largeClaims, now],
  );

  const hasActiveFilters = urlHasActiveFilters || searchText !== '';

  // Keep the URL page canonical when the requested page is clamped or results shrink.
  useEffect(() => {
    if (isLargeScale) return;
    if (isPending || isError || !claims) return;
    if (searchText !== state.q || deferredSearchText !== state.q) return;
    if (state.page === pageData.page) return;
    updateState((prev) => (prev.page === pageData.page ? prev : { ...prev, page: pageData.page }));
  }, [
    claims,
    deferredSearchText,
    isError,
    isLargeScale,
    isPending,
    pageData.page,
    searchText,
    state.page,
    state.q,
    updateState,
  ]);

  // Same URL page canonicalisation for the worker-backed large dataset. Wait until the
  // latest query result arrives so a stale page cannot reset a newer page request.
  const largePageData = workerQuery.pageData;
  const largeIsPending = workerQuery.isPending;
  useEffect(() => {
    if (!isLargeScale || largeClaims === null || largePageData === null || largeIsPending) return;
    if (searchText !== state.q || deferredSearchText !== state.q) return;
    if (state.page === largePageData.page) return;
    const resolvedPage = largePageData.page;
    updateState((prev) => (prev.page === resolvedPage ? prev : { ...prev, page: resolvedPage }));
  }, [
    deferredSearchText,
    isLargeScale,
    largeClaims,
    largeIsPending,
    largePageData,
    searchText,
    state.page,
    state.q,
    updateState,
  ]);

  // Selection is component state (never in the URL). The key captures search, filters, sort,
  // and page; when any of them changes the key mismatch clears selection without an effect.
  const selectionKey = [
    searchText,
    deferredSearchText,
    state.q,
    statusKey,
    queueKey,
    typeKey,
    flagKey,
    state.sort.field,
    state.sort.direction,
    state.page,
    pageData.page,
    largePageData?.page ?? '',
  ].join('|');
  const [selection, setSelection] = useState<{ key: string; ids: Set<string> }>(() => ({
    key: selectionKey,
    ids: new Set<string>(),
  }));
  if (selection.key !== selectionKey) {
    setSelection({ key: selectionKey, ids: new Set<string>() });
  }
  const selectedIds: ReadonlySet<string> =
    selection.key === selectionKey ? selection.ids : EMPTY_SELECTION;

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

  const handleClearSelection = useCallback(() => {
    setSelection({ key: selectionKey, ids: new Set<string>() });
    setBulkResultMessage(null);
  }, [selectionKey]);

  const handleToggleClaim = useCallback(
    (claimId: string) => {
      setBulkResultMessage(null);
      setSelection((prev) => {
        const current = prev.key === selectionKey ? prev.ids : EMPTY_SELECTION;
        const next = new Set(current);
        if (next.has(claimId)) {
          next.delete(claimId);
        } else {
          next.add(claimId);
        }
        return { key: selectionKey, ids: next };
      });
    },
    [selectionKey],
  );

  const handleTogglePage = useCallback(
    (claimIds: readonly string[]) => {
      if (claimIds.length === 0) return;
      setBulkResultMessage(null);
      setSelection((prev) => {
        const current = prev.key === selectionKey ? prev.ids : EMPTY_SELECTION;
        const next = new Set(current);
        const allSelected = claimIds.every((id) => current.has(id));
        for (const id of claimIds) {
          if (allSelected) {
            next.delete(id);
          } else {
            next.add(id);
          }
        }
        return { key: selectionKey, ids: next };
      });
    },
    [selectionKey],
  );

  const openBulkReroute = useCallback(() => {
    setBulkResultMessage(null);
    setBulkAction('reroute');
  }, []);

  const openBulkNote = useCallback(() => {
    setBulkResultMessage(null);
    setBulkAction('note');
  }, []);

  const closeBulkDialog = useCallback(() => {
    if (bulkPending) return;
    setBulkAction(null);
  }, [bulkPending]);

  const finishBulkAction = useCallback(
    (result: BulkActionResult) => {
      if (result.appliedIds.length > 0) {
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: ['claims'] }),
          queryClient.invalidateQueries({ queryKey: ['audit'] }),
          ...result.appliedIds.flatMap((claimId) => [
            queryClient.invalidateQueries({ queryKey: ['claim', claimId] }),
            queryClient.invalidateQueries({ queryKey: ['audit', claimId] }),
          ]),
        ]);
      }
      setBulkResultMessage(formatBulkResultMessage(result));
      setBulkAction(null);
      setSelection({ key: selectionKey, ids: new Set<string>() });
    },
    [queryClient, selectionKey],
  );

  const handleBulkReroute = useCallback(
    async (newQueue: Queue, note: string) => {
      if (bulkPending) return;
      setBulkPending(true);
      try {
        const sourceClaims = isLargeScale ? (largeClaims ?? []) : (claims ?? []);
        const result = await applyBulkReroute(sourceClaims, selectedIds, newQueue, note);
        finishBulkAction(result);
      } finally {
        setBulkPending(false);
      }
    },
    [bulkPending, claims, finishBulkAction, isLargeScale, largeClaims, selectedIds],
  );

  const handleBulkNote = useCallback(
    async (note: string) => {
      if (bulkPending) return;
      setBulkPending(true);
      try {
        const sourceClaims = isLargeScale ? (largeClaims ?? []) : (claims ?? []);
        const result = await applyBulkNote(sourceClaims, selectedIds, note);
        finishBulkAction(result);
      } finally {
        setBulkPending(false);
      }
    },
    [bulkPending, claims, finishBulkAction, isLargeScale, largeClaims, selectedIds],
  );

  const handleClearFilters = useCallback(() => {
    resetSearch();
    clearFilters();
  }, [resetSearch, clearFilters]);

  const total = claims?.length ?? 0;
  const filteredTotal = pageData.total;

  const toolbar = (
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
  );

  const clearFiltersAction = (
    <Button
      type="button"
      variant="outline"
      onClick={handleClearFilters}
      className="min-h-11 md:min-h-8"
    >
      Clear filters
    </Button>
  );

  const largeError = workerQuery.error;
  const largeLoadingLabel =
    largeClaims === null
      ? 'Generating 20,000 simulated claims...'
      : 'Loading claims from the background worker...';

  const bulkBar = (
    <BulkActionsBar
      selectedCount={selectedIds.size}
      resultMessage={bulkResultMessage}
      onReroute={openBulkReroute}
      onAddNote={openBulkNote}
      onClearSelection={handleClearSelection}
    />
  );

  return (
    <section aria-labelledby="queue-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1
          id="queue-heading"
          className="text-[28px] font-semibold leading-tight tracking-[-0.01em] text-foreground"
        >
          Claims queue
        </h1>
        <Link
          href="/claims/new"
          className={cn(buttonVariants({ variant: 'default' }), 'min-h-11 md:min-h-8')}
        >
          Register claim
        </Link>
      </div>

      {isLargeScale ? (
        largeError ? (
          <ErrorState
            title="Could not load the large dataset"
            message={largeError}
            onRetry={workerQuery.retry}
          />
        ) : largeClaims === null || largePageData === null ? (
          <>
            <SummaryStrip summary={null} isLoading />
            <p className="text-sm text-muted-foreground">{largeLoadingLabel}</p>
            <LoadingState rows={6} label={largeLoadingLabel} />
          </>
        ) : (
          <>
            <SummaryStrip summary={largeSummary} />
            {toolbar}
            {bulkBar}

            {largeClaims.length === 0 ? (
              <EmptyState
                title="No claims in the queue."
                description="There are no claims in the simulated dataset yet."
              />
            ) : largePageData.total === 0 ? (
              <EmptyState
                title="No claims match these filters."
                description="Try adjusting or clearing the filters to see more claims."
                action={clearFiltersAction}
              />
            ) : (
              <>
                {isDesktop ? (
                  <QueueTable
                    claims={largePageData.items}
                    sort={sort}
                    now={now}
                    onSortField={handleTableSortField}
                    selectedIds={selectedIds}
                    onToggleClaim={handleToggleClaim}
                    onTogglePage={handleTogglePage}
                  />
                ) : (
                  <QueueCardList claims={largePageData.items} now={now} />
                )}
                <Pagination pageData={largePageData} onPageChange={setPage} />
              </>
            )}
          </>
        )
      ) : isPending ? (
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
          {toolbar}
          {bulkBar}

          {total === 0 ? (
            <EmptyState
              title="No claims in the queue."
              description="There are no claims in the simulated dataset yet."
            />
          ) : filteredTotal === 0 ? (
            <EmptyState
              title="No claims match these filters."
              description="Try adjusting or clearing the filters to see more claims."
              action={clearFiltersAction}
            />
          ) : (
            <>
              {isDesktop ? (
                <QueueTable
                  claims={pageData.items}
                  sort={sort}
                  now={now}
                  onSortField={handleTableSortField}
                  selectedIds={selectedIds}
                  onToggleClaim={handleToggleClaim}
                  onTogglePage={handleTogglePage}
                />
              ) : (
                <QueueCardList claims={pageData.items} now={now} />
              )}
              <Pagination pageData={pageData} onPageChange={setPage} />
            </>
          )}
        </>
      )}

      <BulkActionDialogs
        action={bulkAction}
        pending={bulkPending}
        onCancel={closeBulkDialog}
        onRerouteSubmit={handleBulkReroute}
        onNoteSubmit={handleBulkNote}
      />
    </section>
  );
}
