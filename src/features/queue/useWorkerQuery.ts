'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Page } from '@/domain/paginate';
import { runQuery, type WorkerRequest, type WorkerResponse } from '@/domain/query';
import type { QueueFilters, SortState } from '@/domain/selectors';
import type { ClaimListItem } from '@/services/claimService';

export interface WorkerQueryInput {
  /** Claims to load into the worker. Sent to the worker once per worker instance/array. */
  claims: ClaimListItem[] | null;
  filters: QueueFilters;
  sort: SortState;
  page: number;
  now: Date;
  /** When false the hook does nothing and returns an empty, idle result. */
  enabled: boolean;
}

export interface WorkerQueryResult {
  /** Latest matching worker result, or null before the first result / while disabled. */
  pageData: Page<ClaimListItem> | null;
  /** True while enabled and waiting for the latest query result. */
  isPending: boolean;
  /** User-safe error message if the worker failed, otherwise null. */
  error: string | null;
  /** Recreates the worker (and reloads claims) after an error. */
  retry: () => void;
}

const WORKER_RUNTIME_ERROR = 'The background query worker failed. Retry to try again.';

interface AppliedResult {
  claims: ClaimListItem[] | null;
  signature: string;
  pageData: Page<ClaimListItem> | null;
  error: string | null;
}

function buildSignature(
  filters: QueueFilters,
  sort: SortState,
  page: number,
  now: Date,
  attempt: number,
): string {
  return JSON.stringify([
    attempt,
    filters.q,
    filters.status,
    filters.queue,
    filters.type,
    filters.flag,
    sort.field,
    sort.direction,
    page,
    now.getTime(),
  ]);
}

function fallbackError(error: unknown): string {
  return error instanceof Error && error.message.length > 0 ? error.message : WORKER_RUNTIME_ERROR;
}

/**
 * Runs the queue filter → sort → paginate pipeline in a Web Worker (AGENT.md Section 21.10).
 *
 * - Creates `new Worker(new URL('../../workers/queryWorker.ts', import.meta.url), { type: 'module' })`
 *   in an effect while enabled and terminates it on cleanup/unmount.
 * - Sends the claims array once via a `load` message; later queries send only filters, sort,
 *   page, and `now`, tagged with an incrementing request ID.
 * - Ignores results whose request ID is not the latest.
 * - In environments without `Worker` (for example jsdom tests or blocked workers), falls back to
 *   the same pure `runQuery` on the main thread in a short timeout so the UI remains functional.
 */
export function useWorkerQuery({
  claims,
  filters,
  sort,
  page,
  now,
  enabled,
}: WorkerQueryInput): WorkerQueryResult {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<AppliedResult>({
    claims: null,
    signature: '',
    pageData: null,
    error: null,
  });

  const workerRef = useRef<Worker | null>(null);
  const loadedRef = useRef<{ worker: Worker; claims: ClaimListItem[] } | null>(null);
  const requestIdRef = useRef(0);
  const latestRequestIdRef = useRef(0);
  const latestSignatureRef = useRef('');
  const latestClaimsRef = useRef<ClaimListItem[] | null>(null);

  // Worker lifecycle: create while enabled, terminate on cleanup/unmount or retry.
  useEffect(() => {
    if (!enabled) return undefined;

    workerRef.current = null;
    loadedRef.current = null;
    requestIdRef.current = 0;
    latestRequestIdRef.current = 0;

    if (typeof window === 'undefined' || typeof Worker === 'undefined') {
      return undefined;
    }

    let worker: Worker;
    try {
      worker = new Worker(new URL('../../workers/queryWorker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      // Leave workerRef null so the query effect falls back to the main-thread pipeline.
      return undefined;
    }

    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<WorkerResponse<ClaimListItem>>) => {
      if (workerRef.current !== worker) return;
      const message = event.data;
      if (message.requestId !== latestRequestIdRef.current) return;
      if (message.type === 'result') {
        setResult({
          claims: latestClaimsRef.current,
          signature: latestSignatureRef.current,
          pageData: message.pageData,
          error: null,
        });
      } else if (message.type === 'error') {
        setResult({
          claims: latestClaimsRef.current,
          signature: latestSignatureRef.current,
          pageData: null,
          error: message.message,
        });
      }
    };
    worker.onerror = () => {
      if (workerRef.current !== worker) return;
      setResult({
        claims: latestClaimsRef.current,
        signature: latestSignatureRef.current,
        pageData: null,
        error: WORKER_RUNTIME_ERROR,
      });
    };

    return () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
      if (workerRef.current === worker) {
        workerRef.current = null;
        loadedRef.current = null;
      }
    };
  }, [enabled, attempt]);

  // Load claims once per worker, then send compact query messages.
  useEffect(() => {
    if (!enabled || !claims) return undefined;

    const signature = buildSignature(filters, sort, page, now, attempt);
    latestSignatureRef.current = signature;
    latestClaimsRef.current = claims;

    const worker = workerRef.current;
    if (worker === null) {
      // No Worker available (or creation failed): run the shared pure pipeline on the main
      // thread so the large-scale mode still renders instead of crashing.
      let cancelled = false;
      const timer = window.setTimeout(() => {
        if (cancelled) return;
        try {
          const pageData = runQuery({ claims, filters, sort, page, now });
          setResult({
            claims: latestClaimsRef.current,
            signature: latestSignatureRef.current,
            pageData,
            error: null,
          });
        } catch (fallbackFailure) {
          setResult({
            claims: latestClaimsRef.current,
            signature: latestSignatureRef.current,
            pageData: null,
            error: fallbackError(fallbackFailure),
          });
        }
      }, 0);
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }

    if (loadedRef.current?.worker !== worker || loadedRef.current.claims !== claims) {
      const loadMessage: WorkerRequest<ClaimListItem> = { type: 'load', claims };
      worker.postMessage(loadMessage);
      loadedRef.current = { worker, claims };
    }

    requestIdRef.current += 1;
    const requestId = requestIdRef.current;
    latestRequestIdRef.current = requestId;

    const queryMessage: WorkerRequest<ClaimListItem> = {
      type: 'query',
      requestId,
      filters,
      sort,
      page,
      now: now.toISOString(),
    };
    worker.postMessage(queryMessage);
    return undefined;
  }, [attempt, claims, enabled, filters, now, page, sort]);

  const retry = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  const signature = buildSignature(filters, sort, page, now, attempt);

  return useMemo(() => {
    const matches = enabled && result.claims === claims && result.signature === signature;
    return {
      pageData: enabled ? result.pageData : null,
      isPending: enabled ? !matches : false,
      error: enabled && matches ? result.error : null,
      retry,
    };
  }, [claims, enabled, result, retry, signature]);
}
