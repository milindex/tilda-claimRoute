import { performance } from 'node:perf_hooks';

import { describe, expect, it } from 'vitest';

import { buildDataset } from '@/data/seed';
import { PAGE_SIZE } from '@/domain/constants';
import { paginate } from '@/domain/paginate';
import { filterClaims, sortClaims, type QueueFilters, type SortState } from '@/domain/selectors';

describe('21.6 / 21.13 performance — queue pipeline', () => {
  it('runs filter → sort → paginate over 120 claims under 50 ms', () => {
    const dataset = buildDataset();
    expect(dataset.claims).toHaveLength(120);
    expect(PAGE_SIZE).toBe(25);

    const filters: QueueFilters = { q: '', status: [], queue: [], type: [], flag: [] };
    const sort: SortState = { field: 'priority', direction: 'asc' };
    const now = new Date('2026-12-17T12:00:00.000Z');

    const runPipeline = () => {
      const filtered = filterClaims(dataset.claims, filters);
      const sorted = sortClaims(filtered, sort, now);
      return paginate(sorted, 1, PAGE_SIZE);
    };

    // Warm up code paths before measuring.
    const warmup = runPipeline();
    expect(warmup.total).toBe(120);
    expect(warmup.page).toBe(1);
    expect(warmup.pageCount).toBe(5);
    expect(warmup.from).toBe(1);
    expect(warmup.to).toBe(25);
    expect(warmup.items).toHaveLength(25);

    const durations: number[] = [];
    for (let run = 0; run < 5; run += 1) {
      const start = performance.now();
      const result = runPipeline();
      durations.push(performance.now() - start);
      expect(result.total).toBe(120);
      expect(result.items).toHaveLength(25);
    }

    const sortedDurations = [...durations].sort((a, b) => a - b);
    const median =
      sortedDurations[Math.floor(sortedDurations.length / 2)] ?? Number.POSITIVE_INFINITY;

    expect(durations).toHaveLength(5);
    expect(median).toBeGreaterThanOrEqual(0);
    expect(median).toBeLessThan(50);
  });
});
