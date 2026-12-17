import { describe, expect, it } from 'vitest';

import { paginate } from '@/domain/paginate';

import { deepFreeze } from './helpers';

const items = Array.from({ length: 30 }, (_, index) => index + 1);

describe('21.5 / 21.13 paginate', () => {
  it('returns the first page with 1-based from/to values', () => {
    expect(paginate(items, 1, 10)).toEqual({
      items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      page: 1,
      pageCount: 3,
      total: 30,
      from: 1,
      to: 10,
    });
  });

  it('returns a middle page and the last page', () => {
    expect(paginate(items, 2, 10)).toEqual({
      items: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
      page: 2,
      pageCount: 3,
      total: 30,
      from: 11,
      to: 20,
    });
    expect(paginate(items, 3, 10)).toEqual({
      items: [21, 22, 23, 24, 25, 26, 27, 28, 29, 30],
      page: 3,
      pageCount: 3,
      total: 30,
      from: 21,
      to: 30,
    });
  });

  it('clamps a requested page above the range to the last page', () => {
    expect(paginate(items, 99, 10)).toEqual({
      items: [21, 22, 23, 24, 25, 26, 27, 28, 29, 30],
      page: 3,
      pageCount: 3,
      total: 30,
      from: 21,
      to: 30,
    });
  });

  it('clamps requested pages below 1 or NaN to page 1', () => {
    for (const requested of [0, -2, Number.NaN]) {
      const page = paginate(items, requested, 10);
      expect(page.page).toBe(1);
      expect(page.items).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(page.from).toBe(1);
      expect(page.to).toBe(10);
    }
  });

  it('returns pageCount 1 and from/to 0 for an empty list', () => {
    expect(paginate([], 2, 25)).toEqual({
      items: [],
      page: 1,
      pageCount: 1,
      total: 0,
      from: 0,
      to: 0,
    });
    expect(paginate([], 1, 0)).toEqual({
      items: [],
      page: 1,
      pageCount: 1,
      total: 0,
      from: 0,
      to: 0,
    });
  });

  it('handles partial last pages and invalid page sizes', () => {
    const twentyThree = Array.from({ length: 23 }, (_, index) => index + 1);

    expect(paginate(twentyThree, 3, 10)).toEqual({
      items: [21, 22, 23],
      page: 3,
      pageCount: 3,
      total: 23,
      from: 21,
      to: 23,
    });

    // Invalid pageSize falls back to 1 item per page.
    expect(paginate([1, 2, 3], 2, 0)).toEqual({
      items: [2],
      page: 2,
      pageCount: 3,
      total: 3,
      from: 2,
      to: 2,
    });
    expect(paginate([1, 2, 3], 1, Number.NaN)).toEqual({
      items: [1],
      page: 1,
      pageCount: 3,
      total: 3,
      from: 1,
      to: 1,
    });

    // Fractional pageSize is floored.
    expect(paginate([1, 2, 3, 4, 5], 1, 2.9)).toEqual({
      items: [1, 2],
      page: 1,
      pageCount: 3,
      total: 5,
      from: 1,
      to: 2,
    });
  });

  it('does not mutate the input and returns a new items array', () => {
    const input = deepFreeze([...items]);
    const snapshot = structuredClone(input);
    const page = paginate(input, 1, 10);

    expect(input).toEqual(snapshot);
    expect(page.items).not.toBe(input);
    page.items.push(999);
    expect(input).toEqual(snapshot);
  });
});
