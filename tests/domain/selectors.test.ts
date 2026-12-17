import { describe, expect, it } from 'vitest';

import {
  ageInDays,
  filterClaims,
  sortClaims,
  summarise,
  type QueueFilters,
  type SortDirection,
  type SortField,
  type SortState,
} from '@/domain/selectors';
import type { Claim } from '@/domain/types';

import { deepFreeze, makeClaim, makeFlag } from './helpers';

const NOW = new Date('2026-12-17T12:00:00.000Z');

const claims: Claim[] = [
  makeClaim({
    id: 'CLM-2026-0001',
    claimantName: 'Alice Morgan',
    policyId: 'POL-100001',
    description: 'Rear-end collision at a stop light.',
    type: 'AUTO',
    status: 'OPEN',
    queue: 'FAST_TRACK',
    claimedAmount: 1200,
    reserveAmount: 1200,
    reportedAt: '2026-12-10T12:00:00.000Z',
    updatedAt: '2026-12-11T09:00:00.000Z',
    flags: [],
  }),
  makeClaim({
    id: 'CLM-2026-0002',
    claimantName: 'Bob Chen',
    policyId: 'POL-100002',
    description: 'Burst pipe flooded the kitchen overnight.',
    type: 'PROPERTY',
    status: 'IN_REVIEW',
    queue: 'STANDARD',
    claimedAmount: 8900,
    reserveAmount: 8900,
    reportedAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-15T09:00:00.000Z',
    flags: [makeFlag('DOCUMENT_MISMATCH')],
  }),
  makeClaim({
    id: 'CLM-2026-0003',
    claimantName: 'Cara Singh',
    policyId: 'POL-100003',
    description: 'Whiplash injury reported after rear-end collision.',
    type: 'AUTO',
    status: 'INFO_REQUESTED',
    queue: 'SPECIALIST_INJURY',
    claimedAmount: 6400,
    reserveAmount: 6400,
    reportedAt: '2026-11-27T12:00:00.000Z',
    updatedAt: '2026-12-16T09:00:00.000Z',
    flags: [makeFlag('INJURY_INDICATED')],
  }),
  makeClaim({
    id: 'CLM-2026-0004',
    claimantName: 'Dinesh Patel',
    policyId: 'POL-100004',
    description: 'Storm damage to roof and attic.',
    type: 'PROPERTY',
    status: 'APPROVED',
    queue: 'STANDARD',
    claimedAmount: 52000,
    reserveAmount: 50000,
    approvedAmount: 50000,
    reportedAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-15T09:00:00.000Z',
    flags: [makeFlag('AMOUNT_OUTLIER')],
  }),
  makeClaim({
    id: 'CLM-2026-0005',
    claimantName: 'Elena Rossi',
    policyId: 'POL-100005',
    description: 'Windscreen cracked by a stone.',
    type: 'AUTO',
    status: 'DENIED',
    queue: 'FAST_TRACK',
    claimedAmount: 420,
    reserveAmount: 0,
    denialReason: 'POLICY_LAPSED',
    reportedAt: '2026-12-17T12:00:00.000Z',
    updatedAt: '2026-12-12T09:00:00.000Z',
    flags: [],
  }),
];

function filters(overrides: Partial<QueueFilters> = {}): QueueFilters {
  return { q: '', status: [], queue: [], type: [], flag: [], ...overrides };
}

function sort(field: SortField, direction: SortDirection): SortState {
  return { field, direction };
}

function ids(items: readonly { id: string }[]): string[] {
  return items.map((item) => item.id);
}

describe('6.6 filterClaims — search and filters', () => {
  it('returns all claims for empty or whitespace-only filters', () => {
    expect(ids(filterClaims(claims, filters()))).toEqual([
      'CLM-2026-0001',
      'CLM-2026-0002',
      'CLM-2026-0003',
      'CLM-2026-0004',
      'CLM-2026-0005',
    ]);
    expect(ids(filterClaims(claims, filters({ q: '   ' })))).toHaveLength(5);
  });

  it('searches id, claimantName, policyId and description case-insensitively and trimmed', () => {
    expect(ids(filterClaims(claims, filters({ q: '0003' })))).toEqual(['CLM-2026-0003']);
    expect(ids(filterClaims(claims, filters({ q: '  ALICE  ' })))).toEqual(['CLM-2026-0001']);
    expect(ids(filterClaims(claims, filters({ q: 'bob' })))).toEqual(['CLM-2026-0002']);
    expect(ids(filterClaims(claims, filters({ q: 'pol-100004' })))).toEqual(['CLM-2026-0004']);
    expect(ids(filterClaims(claims, filters({ q: 'KITCHEN' })))).toEqual(['CLM-2026-0002']);
    expect(ids(filterClaims(claims, filters({ q: ' STORM ' })))).toEqual(['CLM-2026-0004']);
    expect(ids(filterClaims(claims, filters({ q: 'collision' })))).toEqual([
      'CLM-2026-0001',
      'CLM-2026-0003',
    ]);
  });

  it('returns nothing when the search query matches no claim', () => {
    expect(filterClaims(claims, filters({ q: 'no-such-claim-text' }))).toEqual([]);
  });

  it('filters by status alone, with empty array meaning all', () => {
    expect(ids(filterClaims(claims, filters({ status: ['IN_REVIEW'] })))).toEqual([
      'CLM-2026-0002',
    ]);
    expect(ids(filterClaims(claims, filters({ status: ['OPEN', 'APPROVED'] })))).toEqual([
      'CLM-2026-0001',
      'CLM-2026-0004',
    ]);
    expect(ids(filterClaims(claims, filters({ status: [] })))).toHaveLength(5);
  });

  it('filters by queue alone, with empty array meaning all', () => {
    expect(ids(filterClaims(claims, filters({ queue: ['STANDARD'] })))).toEqual([
      'CLM-2026-0002',
      'CLM-2026-0004',
    ]);
    expect(ids(filterClaims(claims, filters({ queue: ['FAST_TRACK'] })))).toEqual([
      'CLM-2026-0001',
      'CLM-2026-0005',
    ]);
    expect(ids(filterClaims(claims, filters({ queue: [] })))).toHaveLength(5);
  });

  it('filters by type alone, with empty array meaning all', () => {
    expect(ids(filterClaims(claims, filters({ type: ['AUTO'] })))).toEqual([
      'CLM-2026-0001',
      'CLM-2026-0003',
      'CLM-2026-0005',
    ]);
    expect(ids(filterClaims(claims, filters({ type: ['PROPERTY'] })))).toEqual([
      'CLM-2026-0002',
      'CLM-2026-0004',
    ]);
    expect(ids(filterClaims(claims, filters({ type: [] })))).toHaveLength(5);
  });

  it('filters by any selected flag (ANY-of matching), with empty array meaning all', () => {
    expect(ids(filterClaims(claims, filters({ flag: ['INJURY_INDICATED'] })))).toEqual([
      'CLM-2026-0003',
    ]);
    expect(
      ids(filterClaims(claims, filters({ flag: ['DOCUMENT_MISMATCH', 'AMOUNT_OUTLIER'] }))),
    ).toEqual(['CLM-2026-0002', 'CLM-2026-0004']);
    expect(
      ids(filterClaims(claims, filters({ flag: ['AMOUNT_OUTLIER', 'INJURY_INDICATED'] }))),
    ).toEqual(['CLM-2026-0003', 'CLM-2026-0004']);
    expect(ids(filterClaims(claims, filters({ flag: [] })))).toHaveLength(5);
  });

  it('combines search, status, queue, type and flag filters with AND semantics', () => {
    expect(
      ids(
        filterClaims(
          claims,
          filters({
            q: 'collision',
            status: ['OPEN', 'INFO_REQUESTED'],
            type: ['AUTO'],
          }),
        ),
      ),
    ).toEqual(['CLM-2026-0001', 'CLM-2026-0003']);

    expect(
      ids(
        filterClaims(
          claims,
          filters({
            status: ['IN_REVIEW', 'APPROVED'],
            queue: ['STANDARD'],
            type: ['PROPERTY'],
            flag: ['DOCUMENT_MISMATCH'],
          }),
        ),
      ),
    ).toEqual(['CLM-2026-0002']);

    expect(
      ids(
        filterClaims(
          claims,
          filters({
            type: ['AUTO'],
            flag: ['INJURY_INDICATED', 'AMOUNT_OUTLIER'],
          }),
        ),
      ),
    ).toEqual(['CLM-2026-0003']);
  });
});

describe('6.6 / 21.7 sortClaims — sorting and id tie-breaks', () => {
  it('sorts by age ascending (oldest first) and descending (newest first), breaking ties by id ascending', () => {
    expect(ids(sortClaims(claims, sort('age', 'asc'), NOW))).toEqual([
      'CLM-2026-0003',
      'CLM-2026-0002',
      'CLM-2026-0004',
      'CLM-2026-0001',
      'CLM-2026-0005',
    ]);
    // Descending keeps the id-ascending tie-break between 0002 and 0004.
    expect(ids(sortClaims(claims, sort('age', 'desc'), NOW))).toEqual([
      'CLM-2026-0005',
      'CLM-2026-0001',
      'CLM-2026-0002',
      'CLM-2026-0004',
      'CLM-2026-0003',
    ]);
  });

  it('sorts by amount ascending and descending', () => {
    expect(ids(sortClaims(claims, sort('amount', 'asc'), NOW))).toEqual([
      'CLM-2026-0005',
      'CLM-2026-0001',
      'CLM-2026-0003',
      'CLM-2026-0002',
      'CLM-2026-0004',
    ]);
    expect(ids(sortClaims(claims, sort('amount', 'desc'), NOW))).toEqual([
      'CLM-2026-0004',
      'CLM-2026-0002',
      'CLM-2026-0003',
      'CLM-2026-0001',
      'CLM-2026-0005',
    ]);
  });

  it('sorts by amount with ties broken by id ascending in both directions', () => {
    const tied = [
      makeClaim({ id: 'CLM-2026-0102', claimedAmount: 5000 }),
      makeClaim({ id: 'CLM-2026-0101', claimedAmount: 5000 }),
    ];

    expect(ids(sortClaims(tied, sort('amount', 'asc'), NOW))).toEqual([
      'CLM-2026-0101',
      'CLM-2026-0102',
    ]);
    expect(ids(sortClaims(tied, sort('amount', 'desc'), NOW))).toEqual([
      'CLM-2026-0101',
      'CLM-2026-0102',
    ]);
  });

  it('sorts by priority ascending (highest score first) and descending', () => {
    // Scores at NOW: 0003 = 30 + 20 = 50; 0002 = 30 + 16 = 46;
    // 0004 = 15 + 16 = 31; 0001 = 0 + 7 = 7; 0005 = 0 + 0 = 0.
    expect(ids(sortClaims(claims, sort('priority', 'asc'), NOW))).toEqual([
      'CLM-2026-0003',
      'CLM-2026-0002',
      'CLM-2026-0004',
      'CLM-2026-0001',
      'CLM-2026-0005',
    ]);
    expect(ids(sortClaims(claims, sort('priority', 'desc'), NOW))).toEqual([
      'CLM-2026-0005',
      'CLM-2026-0001',
      'CLM-2026-0004',
      'CLM-2026-0002',
      'CLM-2026-0003',
    ]);
  });

  it('sorts by priority with equal scores broken by id ascending in both directions', () => {
    const tied = [
      makeClaim({
        id: 'CLM-2026-0102',
        flags: [makeFlag('INJURY_INDICATED')],
        reportedAt: '2026-12-17T12:00:00.000Z',
      }),
      makeClaim({
        id: 'CLM-2026-0101',
        flags: [makeFlag('DOCUMENT_MISMATCH')],
        reportedAt: '2026-12-17T12:00:00.000Z',
      }),
    ];

    expect(ids(sortClaims(tied, sort('priority', 'asc'), NOW))).toEqual([
      'CLM-2026-0101',
      'CLM-2026-0102',
    ]);
    expect(ids(sortClaims(tied, sort('priority', 'desc'), NOW))).toEqual([
      'CLM-2026-0101',
      'CLM-2026-0102',
    ]);
  });

  it('sorts by updatedAt ascending and descending, breaking ties by id ascending', () => {
    expect(ids(sortClaims(claims, sort('updated', 'asc'), NOW))).toEqual([
      'CLM-2026-0001',
      'CLM-2026-0005',
      'CLM-2026-0002',
      'CLM-2026-0004',
      'CLM-2026-0003',
    ]);
    expect(ids(sortClaims(claims, sort('updated', 'desc'), NOW))).toEqual([
      'CLM-2026-0003',
      'CLM-2026-0002',
      'CLM-2026-0004',
      'CLM-2026-0005',
      'CLM-2026-0001',
    ]);
  });
});

describe('6.6 summarise and ageInDays — summary totals', () => {
  it('summarises total, zero-filled queue/status counts, open reserve and oldest open age', () => {
    expect(summarise(claims, NOW)).toEqual({
      total: 5,
      byQueue: {
        FAST_TRACK: 2,
        STANDARD: 2,
        SPECIALIST_INJURY: 1,
        INVESTIGATE: 0,
      },
      byStatus: {
        OPEN: 1,
        IN_REVIEW: 1,
        INFO_REQUESTED: 1,
        APPROVED: 1,
        DENIED: 1,
      },
      openReserve: 16500,
      oldestOpenAgeDays: 20,
    });
  });

  it('returns zero-filled totals and a null oldest age for an empty list', () => {
    expect(summarise([], NOW)).toEqual({
      total: 0,
      byQueue: {
        FAST_TRACK: 0,
        STANDARD: 0,
        SPECIALIST_INJURY: 0,
        INVESTIGATE: 0,
      },
      byStatus: {
        OPEN: 0,
        IN_REVIEW: 0,
        INFO_REQUESTED: 0,
        APPROVED: 0,
        DENIED: 0,
      },
      openReserve: 0,
      oldestOpenAgeDays: null,
    });
  });

  it('excludes terminal claims from openReserve and returns null oldestOpenAgeDays when none are open', () => {
    const terminal = claims.filter(
      (claim) => claim.status === 'APPROVED' || claim.status === 'DENIED',
    );
    const summary = summarise(terminal, NOW);

    expect(summary.total).toBe(2);
    expect(summary.openReserve).toBe(0);
    expect(summary.oldestOpenAgeDays).toBeNull();
    expect(summary.byStatus.OPEN).toBe(0);
    expect(summary.byStatus.IN_REVIEW).toBe(0);
    expect(summary.byStatus.INFO_REQUESTED).toBe(0);
    expect(summary.byStatus.APPROVED).toBe(1);
    expect(summary.byStatus.DENIED).toBe(1);
    expect(summary.byQueue.STANDARD).toBe(1);
    expect(summary.byQueue.FAST_TRACK).toBe(1);
  });

  it('computes ageInDays as whole elapsed days with a floor of zero for future dates', () => {
    expect(ageInDays('2026-12-18T12:00:00.000Z', NOW)).toBe(0);
    expect(ageInDays('2026-12-17T13:00:00.000Z', NOW)).toBe(0);
    expect(ageInDays('2026-12-17T12:00:00.000Z', NOW)).toBe(0);
    expect(ageInDays('2026-12-15T13:00:00.000Z', NOW)).toBe(1);
    expect(ageInDays('2026-12-10T12:00:00.000Z', NOW)).toBe(7);
    expect(ageInDays('not-a-date', NOW)).toBe(0);
  });

  it('does not mutate claim inputs for filter, sort or summarise', () => {
    const frozenClaims = deepFreeze(structuredClone(claims));
    const snapshot = structuredClone(frozenClaims);

    const filtered = filterClaims(frozenClaims, filters({ q: 'alice', status: ['OPEN'] }));
    expect(ids(filtered)).toEqual(['CLM-2026-0001']);

    const sorted = sortClaims(frozenClaims, sort('amount', 'desc'), NOW);
    expect(ids(sorted)).toEqual([
      'CLM-2026-0004',
      'CLM-2026-0002',
      'CLM-2026-0003',
      'CLM-2026-0001',
      'CLM-2026-0005',
    ]);
    expect(sorted).not.toBe(frozenClaims);
    expect(filtered).not.toBe(frozenClaims);

    expect(summarise(frozenClaims, NOW).total).toBe(5);
    expect(frozenClaims).toEqual(snapshot);
  });
});
