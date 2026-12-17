import { describe, expect, it } from 'vitest';

import { buildLargeClaims, LARGE_DATASET_SIZE } from '@/data/largeDataset';
import { buildDataset } from '@/data/seed';
import { PAGE_SIZE } from '@/domain/constants';
import { paginate, type Page } from '@/domain/paginate';
import { runQuery, type QueryInput } from '@/domain/query';
import {
  filterClaims,
  sortClaims,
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

function queryIds(
  claimList: readonly Claim[],
  filterOverrides: Partial<QueueFilters> = {},
  sortState: SortState = sort('age', 'asc'),
  page = 1,
  now: Date = NOW,
): string[] {
  return ids(
    runQuery({
      claims: claimList,
      filters: filters(filterOverrides),
      sort: sortState,
      page,
      now,
    }).items,
  );
}

function expectMatchingIds(
  claimList: readonly Claim[],
  filterOverrides: Partial<QueueFilters>,
  expectedIds: string[],
): void {
  expect(queryIds(claimList, filterOverrides).slice().sort()).toEqual(expectedIds.slice().sort());
}

function manualRun<T extends Claim>(input: QueryInput<T>): Page<T> {
  return paginate(
    sortClaims(filterClaims(input.claims, input.filters), input.sort, input.now),
    input.page,
    PAGE_SIZE,
  );
}

function makeNumberedClaims(count: number): Claim[] {
  return Array.from({ length: count }, (_, index) => {
    const number = index + 1;
    const day = String(1 + (number % 17)).padStart(2, '0');
    return makeClaim({
      id: `CLM-2026-${String(number).padStart(4, '0')}`,
      claimantName: `Claimant ${number}`,
      policyId: `POL-${String(100000 + number).padStart(6, '0')}`,
      description: number % 2 === 0 ? 'Water damage claim' : 'Collision damage claim',
      type: number % 5 === 0 ? 'PROPERTY' : 'AUTO',
      status: number % 4 === 0 ? 'IN_REVIEW' : 'OPEN',
      queue: number % 4 === 0 ? 'STANDARD' : 'FAST_TRACK',
      claimedAmount: number * 100,
      reserveAmount: number * 100,
      reportedAt: `2026-12-${day}T10:00:00.000Z`,
      updatedAt: `2026-12-${day}T11:00:00.000Z`,
      flags: number % 10 === 0 ? [makeFlag('INJURY_INDICATED')] : [],
    });
  });
}

describe('21.10 runQuery — filters match selectors filterClaims', () => {
  it('returns all claims for empty or whitespace-only filters', () => {
    expect(queryIds(claims, {})).toHaveLength(5);
    expect(queryIds(claims, { q: '   ' })).toHaveLength(5);
  });

  it('searches id, claimantName, policyId and description case-insensitively and trimmed', () => {
    expectMatchingIds(claims, { q: '0003' }, ['CLM-2026-0003']);
    expectMatchingIds(claims, { q: '  ALICE  ' }, ['CLM-2026-0001']);
    expectMatchingIds(claims, { q: 'bob' }, ['CLM-2026-0002']);
    expectMatchingIds(claims, { q: 'pol-100004' }, ['CLM-2026-0004']);
    expectMatchingIds(claims, { q: 'KITCHEN' }, ['CLM-2026-0002']);
    expectMatchingIds(claims, { q: ' STORM ' }, ['CLM-2026-0004']);
    expectMatchingIds(claims, { q: 'collision' }, ['CLM-2026-0001', 'CLM-2026-0003']);
  });

  it('returns an empty page when the search query matches no claim', () => {
    expect(
      runQuery({
        claims,
        filters: filters({ q: 'no-such-claim-text' }),
        sort: sort('age', 'asc'),
        page: 1,
        now: NOW,
      }),
    ).toEqual({
      items: [],
      page: 1,
      pageCount: 1,
      total: 0,
      from: 0,
      to: 0,
    });
  });

  it('filters by status alone, with empty array meaning all', () => {
    expectMatchingIds(claims, { status: ['IN_REVIEW'] }, ['CLM-2026-0002']);
    expectMatchingIds(claims, { status: ['OPEN', 'APPROVED'] }, ['CLM-2026-0001', 'CLM-2026-0004']);
    expect(queryIds(claims, { status: [] })).toHaveLength(5);
  });

  it('filters by queue alone, with empty array meaning all', () => {
    expectMatchingIds(claims, { queue: ['STANDARD'] }, ['CLM-2026-0002', 'CLM-2026-0004']);
    expectMatchingIds(claims, { queue: ['FAST_TRACK'] }, ['CLM-2026-0001', 'CLM-2026-0005']);
    expect(queryIds(claims, { queue: [] })).toHaveLength(5);
  });

  it('filters by type alone, with empty array meaning all', () => {
    expectMatchingIds(claims, { type: ['AUTO'] }, [
      'CLM-2026-0001',
      'CLM-2026-0003',
      'CLM-2026-0005',
    ]);
    expectMatchingIds(claims, { type: ['PROPERTY'] }, ['CLM-2026-0002', 'CLM-2026-0004']);
    expect(queryIds(claims, { type: [] })).toHaveLength(5);
  });

  it('filters by any selected flag (ANY-of matching), with empty array meaning all', () => {
    expectMatchingIds(claims, { flag: ['INJURY_INDICATED'] }, ['CLM-2026-0003']);
    expectMatchingIds(claims, { flag: ['DOCUMENT_MISMATCH', 'AMOUNT_OUTLIER'] }, [
      'CLM-2026-0002',
      'CLM-2026-0004',
    ]);
    expectMatchingIds(claims, { flag: ['AMOUNT_OUTLIER', 'INJURY_INDICATED'] }, [
      'CLM-2026-0003',
      'CLM-2026-0004',
    ]);
    expect(queryIds(claims, { flag: [] })).toHaveLength(5);
  });

  it('combines search, status, queue, type and flag filters with AND semantics', () => {
    expectMatchingIds(
      claims,
      { q: 'collision', status: ['OPEN', 'INFO_REQUESTED'], type: ['AUTO'] },
      ['CLM-2026-0001', 'CLM-2026-0003'],
    );
    expectMatchingIds(
      claims,
      {
        status: ['IN_REVIEW', 'APPROVED'],
        queue: ['STANDARD'],
        type: ['PROPERTY'],
        flag: ['DOCUMENT_MISMATCH'],
      },
      ['CLM-2026-0002'],
    );
    expectMatchingIds(claims, { type: ['AUTO'], flag: ['INJURY_INDICATED', 'AMOUNT_OUTLIER'] }, [
      'CLM-2026-0003',
    ]);
  });
});

describe('21.10 runQuery — sorting matches selectors sortClaims', () => {
  it('sorts by age ascending (oldest first) and descending, breaking ties by id ascending', () => {
    expect(queryIds(claims, {}, sort('age', 'asc'))).toEqual([
      'CLM-2026-0003',
      'CLM-2026-0002',
      'CLM-2026-0004',
      'CLM-2026-0001',
      'CLM-2026-0005',
    ]);
    expect(queryIds(claims, {}, sort('age', 'desc'))).toEqual([
      'CLM-2026-0005',
      'CLM-2026-0001',
      'CLM-2026-0002',
      'CLM-2026-0004',
      'CLM-2026-0003',
    ]);
  });

  it('sorts by amount ascending and descending', () => {
    expect(queryIds(claims, {}, sort('amount', 'asc'))).toEqual([
      'CLM-2026-0005',
      'CLM-2026-0001',
      'CLM-2026-0003',
      'CLM-2026-0002',
      'CLM-2026-0004',
    ]);
    expect(queryIds(claims, {}, sort('amount', 'desc'))).toEqual([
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

    expect(queryIds(tied, {}, sort('amount', 'asc'))).toEqual(['CLM-2026-0101', 'CLM-2026-0102']);
    expect(queryIds(tied, {}, sort('amount', 'desc'))).toEqual(['CLM-2026-0101', 'CLM-2026-0102']);
  });

  it('sorts by priority ascending (highest score first) and descending', () => {
    expect(queryIds(claims, {}, sort('priority', 'asc'))).toEqual([
      'CLM-2026-0003',
      'CLM-2026-0002',
      'CLM-2026-0004',
      'CLM-2026-0001',
      'CLM-2026-0005',
    ]);
    expect(queryIds(claims, {}, sort('priority', 'desc'))).toEqual([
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

    expect(queryIds(tied, {}, sort('priority', 'asc'))).toEqual(['CLM-2026-0101', 'CLM-2026-0102']);
    expect(queryIds(tied, {}, sort('priority', 'desc'))).toEqual([
      'CLM-2026-0101',
      'CLM-2026-0102',
    ]);
  });

  it('sorts by updatedAt ascending and descending, breaking ties by id ascending', () => {
    expect(queryIds(claims, {}, sort('updated', 'asc'))).toEqual([
      'CLM-2026-0001',
      'CLM-2026-0005',
      'CLM-2026-0002',
      'CLM-2026-0004',
      'CLM-2026-0003',
    ]);
    expect(queryIds(claims, {}, sort('updated', 'desc'))).toEqual([
      'CLM-2026-0003',
      'CLM-2026-0002',
      'CLM-2026-0004',
      'CLM-2026-0005',
      'CLM-2026-0001',
    ]);
  });
});

describe('21.5 / 21.10 runQuery — pagination', () => {
  const numbered = makeNumberedClaims(60);

  it('uses PAGE_SIZE 25 and returns the first, middle and last page slices', () => {
    expect(PAGE_SIZE).toBe(25);

    const first = runQuery({
      claims: numbered,
      filters: filters(),
      sort: sort('amount', 'asc'),
      page: 1,
      now: NOW,
    });
    expect(first.total).toBe(60);
    expect(first.pageCount).toBe(3);
    expect(first.page).toBe(1);
    expect(first.from).toBe(1);
    expect(first.to).toBe(25);
    expect(first.items).toHaveLength(25);
    expect(first.items[0]?.id).toBe('CLM-2026-0001');
    expect(first.items[24]?.id).toBe('CLM-2026-0025');

    const middle = runQuery({
      claims: numbered,
      filters: filters(),
      sort: sort('amount', 'asc'),
      page: 2,
      now: NOW,
    });
    expect(middle.page).toBe(2);
    expect(middle.from).toBe(26);
    expect(middle.to).toBe(50);
    expect(middle.items).toHaveLength(25);
    expect(middle.items[0]?.id).toBe('CLM-2026-0026');
    expect(middle.items[24]?.id).toBe('CLM-2026-0050');

    const last = runQuery({
      claims: numbered,
      filters: filters(),
      sort: sort('amount', 'asc'),
      page: 3,
      now: NOW,
    });
    expect(last.page).toBe(3);
    expect(last.pageCount).toBe(3);
    expect(last.from).toBe(51);
    expect(last.to).toBe(60);
    expect(last.items).toHaveLength(10);
    expect(last.items[0]?.id).toBe('CLM-2026-0051');
    expect(last.items[9]?.id).toBe('CLM-2026-0060');
  });

  it('clamps a requested page above the range to the last page', () => {
    const clamped = runQuery({
      claims: numbered,
      filters: filters(),
      sort: sort('amount', 'asc'),
      page: 99,
      now: NOW,
    });
    expect(clamped.page).toBe(3);
    expect(clamped.pageCount).toBe(3);
    expect(clamped.from).toBe(51);
    expect(clamped.to).toBe(60);
    expect(clamped.items).toHaveLength(10);
  });

  it('clamps requested pages below 1 or NaN to page 1', () => {
    for (const requested of [0, -3, Number.NaN]) {
      const result = runQuery({
        claims: numbered,
        filters: filters(),
        sort: sort('amount', 'asc'),
        page: requested,
        now: NOW,
      });
      expect(result.page).toBe(1);
      expect(result.from).toBe(1);
      expect(result.to).toBe(25);
    }
  });

  it('returns pageCount 1 and from/to 0 when filters produce an empty list', () => {
    const result = runQuery({
      claims: numbered,
      filters: filters({ q: 'matches-nothing-at-all' }),
      sort: sort('age', 'asc'),
      page: 4,
      now: NOW,
    });
    expect(result).toEqual({
      items: [],
      page: 1,
      pageCount: 1,
      total: 0,
      from: 0,
      to: 0,
    });
  });

  it('paginates filtered results and reports the filtered total', () => {
    const result = runQuery({
      claims: numbered,
      filters: filters({ type: ['PROPERTY'] }),
      sort: sort('amount', 'asc'),
      page: 1,
      now: NOW,
    });
    expect(result.total).toBe(12);
    expect(result.pageCount).toBe(1);
    expect(result.from).toBe(1);
    expect(result.to).toBe(12);
    expect(result.items).toHaveLength(12);
    expect(result.items.map((item) => item.id)).toEqual(
      Array.from(
        { length: 12 },
        (_, index) => `CLM-2026-${String((index + 1) * 5).padStart(4, '0')}`,
      ),
    );
  });
});

describe('21.10 runQuery — equivalence with the main-thread pipeline', () => {
  it('matches filterClaims → sortClaims → paginate across filter, sort and page combinations', () => {
    const numbered = makeNumberedClaims(60);
    const filterVariants: QueueFilters[] = [
      filters(),
      filters({ q: 'water' }),
      filters({ q: '  collision  ' }),
      filters({ status: ['OPEN'] }),
      filters({ queue: ['STANDARD'], type: ['AUTO'] }),
      filters({ flag: ['INJURY_INDICATED'] }),
      filters({ q: 'no-match' }),
    ];
    const sortVariants: SortState[] = [
      sort('age', 'asc'),
      sort('age', 'desc'),
      sort('amount', 'asc'),
      sort('amount', 'desc'),
      sort('priority', 'asc'),
      sort('priority', 'desc'),
      sort('updated', 'asc'),
      sort('updated', 'desc'),
    ];
    const pages = [1, 2, 3, 99, 0];

    for (const filterVariant of filterVariants) {
      for (const sortVariant of sortVariants) {
        for (const page of pages) {
          const input: QueryInput<Claim> = {
            claims: numbered,
            filters: filterVariant,
            sort: sortVariant,
            page,
            now: NOW,
          };
          expect(runQuery(input)).toEqual(manualRun(input));
        }
      }
    }
  });

  it('matches the manual pipeline over the scored 120-claim dataset', () => {
    const dataset = buildDataset();
    expect(dataset.claims).toHaveLength(120);

    const cases: Array<{ filters: QueueFilters; sort: SortState; page: number }> = [
      { filters: filters(), sort: sort('age', 'asc'), page: 1 },
      { filters: filters({ q: 'water' }), sort: sort('amount', 'desc'), page: 2 },
      {
        filters: filters({ status: ['OPEN', 'IN_REVIEW'], queue: ['STANDARD'] }),
        sort: sort('priority', 'asc'),
        page: 1,
      },
      {
        filters: filters({ type: ['PROPERTY'], flag: ['AMOUNT_OUTLIER'] }),
        sort: sort('updated', 'desc'),
        page: 3,
      },
    ];

    for (const testCase of cases) {
      const input: QueryInput<Claim> = {
        claims: dataset.claims,
        filters: testCase.filters,
        sort: testCase.sort,
        page: testCase.page,
        now: NOW,
      };
      expect(runQuery(input)).toEqual(manualRun(input));
    }
  });

  it('does not mutate its inputs and returns a new items array', () => {
    const frozenClaims = deepFreeze(structuredClone(claims));
    const snapshot = structuredClone(frozenClaims);
    const inputFilters = filters({ q: 'collision', status: ['OPEN', 'INFO_REQUESTED'] });
    const inputSort = sort('amount', 'desc');

    const result = runQuery({
      claims: frozenClaims,
      filters: inputFilters,
      sort: inputSort,
      page: 1,
      now: NOW,
    });

    expect(result.items.map((item) => item.id)).toEqual(['CLM-2026-0003', 'CLM-2026-0001']);
    expect(result.items).not.toBe(frozenClaims);
    expect(frozenClaims).toEqual(snapshot);
    expect(inputFilters).toEqual(filters({ q: 'collision', status: ['OPEN', 'INFO_REQUESTED'] }));
    expect(inputSort).toEqual(sort('amount', 'desc'));
  });
});

describe('21.10 buildLargeClaims — deterministic large dataset', () => {
  it('exports a size of 20,000 and builds deterministic, valid list items', () => {
    expect(LARGE_DATASET_SIZE).toBe(20_000);

    const first = buildLargeClaims(20);
    const second = buildLargeClaims(20);

    expect(first).toEqual(second);
    expect(first).toHaveLength(20);
    expect(first[0]?.id).toBe('CLM-2026-10001');
    expect(new Set(first.map((claim) => claim.id)).size).toBe(20);
    expect(new Set(first.map((claim) => claim.policyId)).size).toBe(20);

    const typeCounts = first.reduce<Record<string, number>>((counts, claim) => {
      counts[claim.type] = (counts[claim.type] ?? 0) + 1;
      return counts;
    }, {});
    expect(typeCounts).toEqual({ AUTO: 12, PROPERTY: 8 });

    const statusCounts = first.reduce<Record<string, number>>((counts, claim) => {
      counts[claim.status] = (counts[claim.status] ?? 0) + 1;
      return counts;
    }, {});
    expect(statusCounts).toEqual({
      OPEN: 9,
      IN_REVIEW: 4,
      INFO_REQUESTED: 2,
      APPROVED: 3,
      DENIED: 2,
    });

    for (const claim of first) {
      expect(claim.isSimulatedFixture).toBe(false);
      expect(claim.version).toBe(1);
      expect(claim.description.length).toBeGreaterThan(0);
      expect(Number.isFinite(Date.parse(claim.reportedAt))).toBe(true);
      expect(Number.isFinite(Date.parse(claim.updatedAt))).toBe(true);
      expect(claim.claimantName.length).toBeGreaterThan(0);
      if (claim.type === 'PROPERTY') expect(claim.injuryIndicated).toBe(false);

      if (claim.status === 'DENIED') {
        expect(claim.reserveAmount).toBe(0);
        expect(claim.denialReason).not.toBeNull();
      } else {
        expect(claim.denialReason).toBeNull();
        expect(claim.reserveAmount).toBeGreaterThan(0);
        if (claim.status === 'APPROVED') {
          expect(claim.reserveAmount).toBeLessThanOrEqual(claim.claimedAmount);
        } else {
          expect(claim.reserveAmount).toBe(claim.claimedAmount);
        }
      }
    }
  });
});
