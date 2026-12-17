'use client';

import { useCallback, useDeferredValue, useEffect, useRef, useState } from 'react';
import { SEARCH_DEBOUNCE_MS } from '@/domain/constants';

export interface QueueSearchState {
  /** Immediate input value, so typing never lags. */
  searchText: string;
  /** Deferred value used for filtering (AGENT.md Section 21.6). */
  deferredSearchText: string;
  setSearchText: (value: string) => void;
  clearSearch: () => void;
  resetSearch: () => void;
}

/**
 * Manages the queue search input separately from its debounced URL `q` commit.
 * Filtering uses `useDeferredValue(searchText)`; `SEARCH_DEBOUNCE_MS` only debounces the URL.
 */
export function useQueueSearch(
  committedQ: string,
  onCommitQ: (q: string) => void,
): QueueSearchState {
  const [searchText, setSearchText] = useState(committedQ);
  const deferredSearchText = useDeferredValue(searchText);
  const committedRef = useRef(committedQ);
  const timerRef = useRef<number | null>(null);

  const cancelPendingCommit = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Sync the input when the URL q changes from outside (back/forward, clear filters).
  useEffect(() => {
    if (committedQ === committedRef.current) return;
    committedRef.current = committedQ;
    cancelPendingCommit();
    setSearchText(committedQ);
  }, [committedQ, cancelPendingCommit]);

  // Debounce URL updates while typing; filtering uses deferredSearchText instead.
  useEffect(() => {
    if (searchText === committedRef.current) return;
    const timer = window.setTimeout(() => {
      timerRef.current = null;
      if (searchText === committedRef.current) return;
      committedRef.current = searchText;
      onCommitQ(searchText);
    }, SEARCH_DEBOUNCE_MS);
    timerRef.current = timer;
    return () => {
      window.clearTimeout(timer);
      if (timerRef.current === timer) timerRef.current = null;
    };
  }, [searchText, onCommitQ]);

  const clearSearch = useCallback(() => {
    cancelPendingCommit();
    committedRef.current = '';
    setSearchText('');
    onCommitQ('');
  }, [cancelPendingCommit, onCommitQ]);

  const resetSearch = useCallback(() => {
    cancelPendingCommit();
    committedRef.current = '';
    setSearchText('');
  }, [cancelPendingCommit]);

  return { searchText, deferredSearchText, setSearchText, clearSearch, resetSearch };
}
