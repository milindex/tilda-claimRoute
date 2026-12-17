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

/** Query params owned by the queue URL schema; every other param is preserved on writes. */
const QUEUE_OWNED_PARAM_KEYS: ReadonlySet<string> = new Set([
  'q',
  'status',
  'queue',
  'type',
  'flag',
  'sort',
  'dir',
  'page',
]);

/**
 * Returns the raw query-string pairs for params the queue does not own (for example
 * `scale=large` and `debug=1`), preserving their original encoding and order.
 */
function extractPreservedQuery(searchString: string): string {
  if (searchString.length === 0) return '';
  const pairs = searchString.replace(/^\?/, '').split('&');
  const preserved: string[] = [];
  for (const pair of pairs) {
    if (pair.length === 0) continue;
    const equalsIndex = pair.indexOf('=');
    const rawKey = equalsIndex === -1 ? pair : pair.slice(0, equalsIndex);
    let key: string;
    try {
      key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
    } catch {
      key = rawKey;
    }
    if (!QUEUE_OWNED_PARAM_KEYS.has(key)) {
      preserved.push(pair);
    }
  }
  return preserved.join('&');
}

/** Combines preserved non-queue params with a serialised queue query string. */
function withPreservedParams(serialisedQueueUrl: string, preservedQuery: string): string {
  if (preservedQuery.length === 0) return serialisedQueueUrl;
  const queueQuery = serialisedQueueUrl.startsWith('?')
    ? serialisedQueueUrl.slice(1)
    : serialisedQueueUrl;
  return queueQuery.length === 0 ? `?${preservedQuery}` : `?${preservedQuery}&${queueQuery}`;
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
      const preservedQuery = extractPreservedQuery(searchStringRef.current);
      router.replace(
        `${pathname}${withPreservedParams(serialiseQueueUrl(finalState), preservedQuery)}`,
        { scroll: false },
      );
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
    const preservedQuery = extractPreservedQuery(searchStringRef.current);
    router.replace(
      `${pathname}${withPreservedParams(serialiseQueueUrl(DEFAULT_QUEUE_URL_STATE), preservedQuery)}`,
      { scroll: false },
    );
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
