'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { DEFAULT_SORT } from '@/domain/constants';
import {
  DEFAULT_QUEUE_URL_STATE,
  parseQueueUrl,
  serialiseQueueUrl,
  type QueueUrlState,
} from '@/domain/urlState';

export interface QueueUrlStateResult {
  state: QueueUrlState;
  updateState: (updater: (prev: QueueUrlState) => QueueUrlState) => void;
  setPage: (page: number) => void;
  clearFilters: () => void;
  hasActiveFilters: boolean;
}

function sameList<T>(left: readonly T[], right: readonly T[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
}

function sameFilters(left: QueueUrlState, right: QueueUrlState): boolean {
  return (
    left.q === right.q &&
    sameList(left.status, right.status) &&
    sameList(left.queue, right.queue) &&
    sameList(left.type, right.type) &&
    sameList(left.flag, right.flag) &&
    left.sort.field === right.sort.field &&
    left.sort.direction === right.sort.direction
  );
}

/**
 * Reads queue filters/sort/page from the URL and writes changes back with `router.replace`.
 * The URL is the single source of truth; any filter, search, or sort change resets page 1.
 */
export function useQueueUrlState(): QueueUrlStateResult {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const searchParams = useSearchParams();
  const searchString = searchParams.toString();

  const searchStringRef = useRef(searchString);
  useEffect(() => {
    searchStringRef.current = searchString;
  }, [searchString]);

  const state = useMemo(() => parseQueueUrl(searchString), [searchString]);

  const updateState = useCallback(
    (updater: (prev: QueueUrlState) => QueueUrlState) => {
      const prev = parseQueueUrl(searchStringRef.current);
      const next = updater(prev);
      const filtersChanged = !sameFilters(prev, next);
      const requestedPage = Number.isFinite(next.page) ? Math.floor(next.page) : 1;
      const page = filtersChanged ? 1 : Math.max(1, requestedPage);
      const finalState: QueueUrlState = { ...next, page };
      router.replace(`${pathname}${serialiseQueueUrl(finalState)}`, { scroll: false });
    },
    [pathname, router],
  );

  const setPage = useCallback(
    (page: number) => {
      updateState((prev) => ({ ...prev, page }));
    },
    [updateState],
  );

  const clearFilters = useCallback(() => {
    router.replace(`${pathname}${serialiseQueueUrl(DEFAULT_QUEUE_URL_STATE)}`, { scroll: false });
  }, [pathname, router]);

  const hasActiveFilters =
    state.q !== '' ||
    state.status.length > 0 ||
    state.queue.length > 0 ||
    state.type.length > 0 ||
    state.flag.length > 0 ||
    state.sort.field !== DEFAULT_SORT.field ||
    state.sort.direction !== DEFAULT_SORT.direction;

  return useMemo(
    () => ({ state, updateState, setPage, clearFilters, hasActiveFilters }),
    [state, updateState, setPage, clearFilters, hasActiveFilters],
  );
}
