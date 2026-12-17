import { PAGE_SIZE } from './constants';
import { paginate, type Page } from './paginate';
import {
  filterClaims,
  sortClaims,
  type QueueClaim,
  type QueueFilters,
  type SortState,
} from './selectors';

/**
 * Input for the pure queue query pipeline (AGENT.md Section 21.10).
 * The same shape is used on the main thread and inside the query worker.
 */
export interface QueryInput<T extends QueueClaim> {
  claims: readonly T[];
  filters: QueueFilters;
  sort: SortState;
  page: number;
  now: Date;
}

/**
 * Runs filter → sort → paginate and returns the same `Page` the main-thread queue produces.
 * Pure: contains no DOM or React code, does not mutate inputs, and uses the shared `PAGE_SIZE`.
 */
export function runQuery<T extends QueueClaim>(input: QueryInput<T>): Page<T> {
  const filtered = filterClaims(input.claims, input.filters);
  const sorted = sortClaims(filtered, input.sort, input.now);
  return paginate(sorted, input.page, PAGE_SIZE);
}

/** Worker message protocol shared by `src/workers/queryWorker.ts` and `useWorkerQuery`. */

export interface LoadClaimsMessage<T extends QueueClaim = QueueClaim> {
  type: 'load';
  claims: T[];
}

export interface QueryClaimsMessage {
  type: 'query';
  requestId: number;
  filters: QueueFilters;
  sort: SortState;
  page: number;
  /** ISO datetime; the worker reconstructs a `Date` before calling `runQuery`. */
  now: string;
}

export type WorkerRequest<T extends QueueClaim = QueueClaim> =
  LoadClaimsMessage<T> | QueryClaimsMessage;

export interface WorkerResultMessage<T extends QueueClaim = QueueClaim> {
  type: 'result';
  requestId: number;
  pageData: Page<T>;
}

export interface WorkerErrorMessage {
  type: 'error';
  requestId: number;
  message: string;
}

export type WorkerResponse<T extends QueueClaim = QueueClaim> =
  WorkerResultMessage<T> | WorkerErrorMessage;
