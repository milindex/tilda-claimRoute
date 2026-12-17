import { z } from 'zod';

import type { QueueFilters, SortState } from './selectors';
import {
  CLAIM_STATUSES,
  CLAIM_TYPES,
  FLAG_CODES,
  QUEUES,
  type ClaimStatus,
  type ClaimType,
  type FlagCode,
  type Queue,
} from './types';

export const SORT_FIELDS = ['age', 'amount', 'priority', 'updated'] as const;
export const SORT_DIRECTIONS = ['asc', 'desc'] as const;

export interface QueueUrlState extends QueueFilters {
  sort: SortState;
  page: number;
}

function createDefaultState(): QueueUrlState {
  return {
    q: '',
    status: [],
    queue: [],
    type: [],
    flag: [],
    sort: { field: 'age', direction: 'asc' },
    page: 1,
  };
}

/** Default queue URL state: no filters, sorted by age ascending, first page. */
export const DEFAULT_QUEUE_URL_STATE: QueueUrlState = createDefaultState();

const rawQueueUrlSchema = z.object({
  q: z.string().max(80).catch(''),
  status: z.string().catch(''),
  queue: z.string().catch(''),
  type: z.string().catch(''),
  flag: z.string().catch(''),
  sort: z.enum(SORT_FIELDS).catch('age'),
  dir: z.enum(SORT_DIRECTIONS).catch('asc'),
  page: z.coerce.number().int().min(1).catch(1),
});

function toSearchParams(input: URLSearchParams | string): URLSearchParams {
  if (typeof input !== 'string') return input;
  const query = input.startsWith('?') ? input.slice(1) : input;
  return new URLSearchParams(query);
}

function parseEnumList<T extends string>(raw: string, allowed: readonly T[]): T[] {
  const selected = new Set(
    raw
      .split(',')
      .map((token) => token.trim())
      .filter((token) => token.length > 0),
  );
  return allowed.filter((value) => selected.has(value));
}

function canonicalEnumList<T extends string>(values: readonly T[], allowed: readonly T[]): T[] {
  const selected = new Set(values);
  return allowed.filter((value) => selected.has(value));
}

/**
 * Parses queue URL query parameters into view state (AGENT.md Section 6.7 / 21.5).
 * Never throws: unknown list values are dropped, invalid sort/dir/page fall back to defaults.
 */
export function parseQueueUrl(input: URLSearchParams | string): QueueUrlState {
  const params = toSearchParams(input);
  const raw = {
    q: params.get('q') ?? '',
    status: params.get('status') ?? '',
    queue: params.get('queue') ?? '',
    type: params.get('type') ?? '',
    flag: params.get('flag') ?? '',
    sort: params.get('sort') ?? '',
    dir: params.get('dir') ?? '',
    page: params.get('page') ?? '',
  };

  const parsed = rawQueueUrlSchema.safeParse(raw);
  if (!parsed.success) {
    return createDefaultState();
  }

  const data = parsed.data;
  return {
    q: data.q,
    status: parseEnumList<ClaimStatus>(data.status, CLAIM_STATUSES),
    queue: parseEnumList<Queue>(data.queue, QUEUES),
    type: parseEnumList<ClaimType>(data.type, CLAIM_TYPES),
    flag: parseEnumList<FlagCode>(data.flag, FLAG_CODES),
    sort: { field: data.sort, direction: data.dir },
    page: data.page,
  };
}

/**
 * Serialises view state back to a query string. Default-valued parameters are omitted,
 * so the default state serialises to '' (the queue URL is '/'). Parameter order is fixed:
 * q, status, queue, type, flag, sort, dir, page.
 */
export function serialiseQueueUrl(state: QueueUrlState): string {
  const parts: string[] = [];

  if (state.q !== '') {
    parts.push(`q=${encodeURIComponent(state.q)}`);
  }

  const status = canonicalEnumList(state.status, CLAIM_STATUSES);
  if (status.length > 0) parts.push(`status=${status.join(',')}`);

  const queue = canonicalEnumList(state.queue, QUEUES);
  if (queue.length > 0) parts.push(`queue=${queue.join(',')}`);

  const type = canonicalEnumList(state.type, CLAIM_TYPES);
  if (type.length > 0) parts.push(`type=${type.join(',')}`);

  const flag = canonicalEnumList(state.flag, FLAG_CODES);
  if (flag.length > 0) parts.push(`flag=${flag.join(',')}`);

  const validSortField = (SORT_FIELDS as readonly string[]).includes(state.sort.field);
  if (validSortField && state.sort.field !== 'age') {
    parts.push(`sort=${state.sort.field}`);
  }

  const validDirection = (SORT_DIRECTIONS as readonly string[]).includes(state.sort.direction);
  if (validDirection && state.sort.direction !== 'asc') {
    parts.push(`dir=${state.sort.direction}`);
  }

  if (Number.isInteger(state.page) && state.page > 1) {
    parts.push(`page=${state.page}`);
  }

  return parts.length === 0 ? '' : `?${parts.join('&')}`;
}
