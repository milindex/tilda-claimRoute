import { priorityScore } from './scoring';
import {
  CLAIM_STATUSES,
  QUEUES,
  type Claim,
  type ClaimStatus,
  type ClaimType,
  type FlagCode,
  type Queue,
} from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
const OPEN_STATUSES: readonly ClaimStatus[] = ['OPEN', 'IN_REVIEW', 'INFO_REQUESTED'];

export interface QueueFilters {
  q: string;
  status: ClaimStatus[];
  queue: Queue[];
  type: ClaimType[];
  flag: FlagCode[];
}

/**
 * Minimal claim fields needed by queue filtering, sorting, priority scoring and summaries.
 * Both full `Claim` records and service `ClaimListItem`s satisfy this shape.
 */
export type QueueClaim = Pick<
  Claim,
  | 'id'
  | 'claimantName'
  | 'policyId'
  | 'description'
  | 'type'
  | 'status'
  | 'queue'
  | 'claimedAmount'
  | 'reserveAmount'
  | 'reportedAt'
  | 'updatedAt'
  | 'flags'
>;

export type SortField = 'age' | 'amount' | 'priority' | 'updated';
export type SortDirection = 'asc' | 'desc';

export interface SortState {
  field: SortField;
  direction: SortDirection;
}

export interface QueueSummary {
  total: number;
  byQueue: Record<Queue, number>;
  byStatus: Record<ClaimStatus, number>;
  /** Sum of reserveAmount where status is OPEN, IN_REVIEW, or INFO_REQUESTED. */
  openReserve: number;
  /** Oldest whole-day age among non-terminal claims, or null when there are none. */
  oldestOpenAgeDays: number | null;
}

/** Minimal claim shape required to compute queue totals (allows ClaimListItem input). */
export type SummaryClaim = Pick<Claim, 'status' | 'queue' | 'reserveAmount' | 'reportedAt'>;

/** Whole days elapsed since an ISO date/datetime, never negative. */
export function ageInDays(dateIso: string, now: Date): number {
  const thenMs = Date.parse(dateIso);
  const nowMs = now.getTime();
  if (!Number.isFinite(thenMs) || !Number.isFinite(nowMs)) return 0;
  return Math.max(0, Math.floor((nowMs - thenMs) / DAY_MS));
}

function isNonTerminal(status: ClaimStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

/**
 * Filters claims by search text, status, queue, type, and flags (AGENT.md Section 6.6).
 * Empty arrays and blank search mean "no restriction". Flag filtering matches a claim when
 * it has ANY of the selected flags. Returns a new array; the input is not mutated.
 */
export function filterClaims<T extends QueueClaim>(claims: readonly T[], filters: QueueFilters): T[] {
  const query = filters.q.trim().toLowerCase();
  const statuses = new Set<ClaimStatus>(filters.status);
  const queues = new Set<Queue>(filters.queue);
  const types = new Set<ClaimType>(filters.type);
  const flags = new Set<FlagCode>(filters.flag);

  return claims.filter((claim) => {
    if (query.length > 0) {
      const matches =
        claim.id.toLowerCase().includes(query) ||
        claim.claimantName.toLowerCase().includes(query) ||
        claim.policyId.toLowerCase().includes(query) ||
        claim.description.toLowerCase().includes(query);
      if (!matches) return false;
    }

    if (statuses.size > 0 && !statuses.has(claim.status)) return false;
    if (queues.size > 0 && !queues.has(claim.queue)) return false;
    if (types.size > 0 && !types.has(claim.type)) return false;

    if (flags.size > 0 && !claim.flags.some((flag) => flags.has(flag.code))) {
      return false;
    }

    return true;
  });
}

function compareIds(a: QueueClaim, b: QueueClaim): number {
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

function comparePrimary(
  a: QueueClaim,
  b: QueueClaim,
  sort: SortState,
  now: Date,
  priorityById: ReadonlyMap<string, number>,
): number {
  switch (sort.field) {
    case 'age': {
      // Ascending means oldest first: the oldest claim has the largest age in days.
      const ageA = ageInDays(a.reportedAt, now);
      const ageB = ageInDays(b.reportedAt, now);
      const diff = ageB - ageA;
      return sort.direction === 'asc' ? diff : -diff;
    }
    case 'amount': {
      const diff = a.claimedAmount - b.claimedAmount;
      return sort.direction === 'asc' ? diff : -diff;
    }
    case 'priority': {
      // Ascending means highest priority first: the highest score comes first.
      const scoreA = priorityById.get(a.id) ?? 0;
      const scoreB = priorityById.get(b.id) ?? 0;
      const diff = scoreB - scoreA;
      return sort.direction === 'asc' ? diff : -diff;
    }
    case 'updated': {
      const timeA = Date.parse(a.updatedAt);
      const timeB = Date.parse(b.updatedAt);
      const diff = (Number.isFinite(timeA) ? timeA : 0) - (Number.isFinite(timeB) ? timeB : 0);
      return sort.direction === 'asc' ? diff : -diff;
    }
  }
}

/**
 * Sorts claims per Section 6.6 / 21.7. Ties are always broken by claim ID ascending,
 * regardless of the sort direction. Returns a new array; the input is not mutated.
 */
export function sortClaims<T extends QueueClaim>(
  claims: readonly T[],
  sort: SortState,
  now: Date,
): T[] {
  const priorityById = new Map<string, number>();
  if (sort.field === 'priority') {
    for (const claim of claims) {
      priorityById.set(claim.id, priorityScore(claim, now).total);
    }
  }

  return [...claims].sort((a, b) => {
    const primary = comparePrimary(a, b, sort, now, priorityById);
    if (primary !== 0) return primary;
    return compareIds(a, b);
  });
}

/** Queue summary totals (AGENT.md Section 6.6). Every queue and status key is present. */
export function summarise(claims: readonly SummaryClaim[], now: Date = new Date()): QueueSummary {
  const byQueue = QUEUES.reduce<Record<Queue, number>>(
    (counts, queue) => {
      counts[queue] = 0;
      return counts;
    },
    {} as Record<Queue, number>,
  );
  const byStatus = CLAIM_STATUSES.reduce<Record<ClaimStatus, number>>(
    (counts, status) => {
      counts[status] = 0;
      return counts;
    },
    {} as Record<ClaimStatus, number>,
  );

  let openReserve = 0;
  let oldestOpenAgeDays: number | null = null;

  for (const claim of claims) {
    byQueue[claim.queue] += 1;
    byStatus[claim.status] += 1;

    if (isNonTerminal(claim.status)) {
      openReserve += claim.reserveAmount;
      const age = ageInDays(claim.reportedAt, now);
      oldestOpenAgeDays = oldestOpenAgeDays === null ? age : Math.max(oldestOpenAgeDays, age);
    }
  }

  return {
    total: claims.length,
    byQueue,
    byStatus,
    openReserve,
    oldestOpenAgeDays,
  };
}
