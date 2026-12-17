import { describe, expect, it } from 'vitest';

import {
  DEFAULT_QUEUE_URL_STATE,
  SORT_DIRECTIONS,
  SORT_FIELDS,
  parseQueueUrl,
  serialiseQueueUrl,
  type QueueUrlState,
} from '@/domain/urlState';

function makeState(overrides: Partial<QueueUrlState> = {}): QueueUrlState {
  return {
    q: '',
    status: [],
    queue: [],
    type: [],
    flag: [],
    sort: { field: 'age', direction: 'asc' },
    page: 1,
    ...overrides,
  };
}

describe('6.7 / 21.5 queue URL state', () => {
  it('parses empty and bare query strings to the default state', () => {
    const expected = {
      q: '',
      status: [],
      queue: [],
      type: [],
      flag: [],
      sort: { field: 'age', direction: 'asc' },
      page: 1,
    };

    expect(DEFAULT_QUEUE_URL_STATE).toEqual(expected);
    expect(parseQueueUrl('')).toEqual(expected);
    expect(parseQueueUrl('?')).toEqual(expected);
    expect(parseQueueUrl(new URLSearchParams())).toEqual(expected);
    expect(parseQueueUrl('')).not.toBe(DEFAULT_QUEUE_URL_STATE);
  });

  it('round-trips a canonical query string through parse and serialise', () => {
    const query =
      '?q=damage&status=OPEN,IN_REVIEW&queue=FAST_TRACK,STANDARD&type=AUTO,PROPERTY&flag=DUPLICATE_SUSPECT,INJURY_INDICATED&sort=amount&dir=desc&page=3';

    const parsed = parseQueueUrl(query);
    expect(parsed).toEqual({
      q: 'damage',
      status: ['OPEN', 'IN_REVIEW'],
      queue: ['FAST_TRACK', 'STANDARD'],
      type: ['AUTO', 'PROPERTY'],
      flag: ['DUPLICATE_SUSPECT', 'INJURY_INDICATED'],
      sort: { field: 'amount', direction: 'desc' },
      page: 3,
    });
    expect(serialiseQueueUrl(parsed)).toBe(query);
    expect(parseQueueUrl(query.slice(1))).toEqual(parsed);
    expect(parseQueueUrl(new URLSearchParams(query.slice(1)))).toEqual(parsed);
  });

  it('encodes and round-trips search text containing spaces and punctuation', () => {
    const state = makeState({ q: 'rear end & water' });
    const serialised = serialiseQueueUrl(state);

    expect(serialised).toBe('?q=rear%20end%20%26%20water');
    expect(parseQueueUrl(serialised).q).toBe('rear end & water');
  });

  it('drops unknown enum values silently', () => {
    const parsed = parseQueueUrl(
      '?status=OPEN,BOGUS,IN_REVIEW,NOPE&queue=INVESTIGATE,UNKNOWN&type=SPACE&flag=NOT_A_FLAG,INJURY_INDICATED',
    );

    expect(parsed.status).toEqual(['OPEN', 'IN_REVIEW']);
    expect(parsed.queue).toEqual(['INVESTIGATE']);
    expect(parsed.type).toEqual([]);
    expect(parsed.flag).toEqual(['INJURY_INDICATED']);

    const allUnknown = parseQueueUrl(
      '?status=NOT_A_STATUS&queue=NOT_A_QUEUE&type=NOT_A_TYPE&flag=NOT_A_FLAG',
    );
    expect(allUnknown.status).toEqual([]);
    expect(allUnknown.queue).toEqual([]);
    expect(allUnknown.type).toEqual([]);
    expect(allUnknown.flag).toEqual([]);
  });

  it('falls back to defaults for invalid sort or direction values', () => {
    expect(parseQueueUrl('?sort=bogus&dir=sideways').sort).toEqual({
      field: 'age',
      direction: 'asc',
    });
    expect(parseQueueUrl('?sort=amount&dir=up').sort).toEqual({
      field: 'amount',
      direction: 'asc',
    });
    expect(parseQueueUrl('?sort=nope&dir=desc').sort).toEqual({
      field: 'age',
      direction: 'desc',
    });
    expect(parseQueueUrl('?sort=priority&dir=desc').sort).toEqual({
      field: 'priority',
      direction: 'desc',
    });
  });

  it('parses valid pages and turns invalid page values into 1', () => {
    expect(parseQueueUrl('?page=1').page).toBe(1);
    expect(parseQueueUrl('?page=4').page).toBe(4);

    const invalidPages = ['abc', '0', '-2', '1.5', '', '2.5', 'NaN', 'Infinity'];
    for (const raw of invalidPages) {
      expect(parseQueueUrl(`?page=${encodeURIComponent(raw)}`).page).toBe(1);
    }
  });

  it('falls back to an empty q when it exceeds 80 characters and keeps exactly 80', () => {
    const eighty = 'a'.repeat(80);
    const eightyOne = 'a'.repeat(81);

    expect(parseQueueUrl(`?q=${eighty}`).q).toBe(eighty);
    expect(parseQueueUrl(`?q=${eightyOne}`).q).toBe('');
  });

  it('omits default parameters when serialising', () => {
    expect(serialiseQueueUrl(DEFAULT_QUEUE_URL_STATE)).toBe('');
    expect(serialiseQueueUrl(makeState())).toBe('');

    const cases: Array<[Partial<QueueUrlState>, string]> = [
      [{ q: 'water' }, '?q=water'],
      [{ status: ['OPEN'] }, '?status=OPEN'],
      [{ queue: ['STANDARD'] }, '?queue=STANDARD'],
      [{ type: ['PROPERTY'] }, '?type=PROPERTY'],
      [{ flag: ['INJURY_INDICATED'] }, '?flag=INJURY_INDICATED'],
      [{ sort: { field: 'amount', direction: 'asc' } }, '?sort=amount'],
      [{ sort: { field: 'age', direction: 'desc' } }, '?dir=desc'],
      [{ page: 2 }, '?page=2'],
    ];

    for (const [overrides, expected] of cases) {
      expect(serialiseQueueUrl(makeState(overrides))).toBe(expected);
    }
  });

  it('serialises parameters in the order q, status, queue, type, flag, sort, dir, page', () => {
    const state = makeState({
      q: 'water',
      status: ['DENIED', 'OPEN'],
      queue: ['STANDARD', 'FAST_TRACK'],
      type: ['PROPERTY', 'AUTO'],
      flag: ['INJURY_INDICATED', 'DUPLICATE_SUSPECT'],
      sort: { field: 'priority', direction: 'desc' },
      page: 3,
    });

    expect(serialiseQueueUrl(state)).toBe(
      '?q=water&status=OPEN,DENIED&queue=FAST_TRACK,STANDARD&type=AUTO,PROPERTY&flag=DUPLICATE_SUSPECT,INJURY_INDICATED&sort=priority&dir=desc&page=3',
    );
  });

  it('dedupes enum lists and returns them in canonical allowed order on parse and serialise', () => {
    const parsed = parseQueueUrl(
      '?status=DENIED,OPEN,OPEN,DENIED&queue=STANDARD,STANDARD&type=PROPERTY,AUTO&flag=INJURY_INDICATED,DUPLICATE_SUSPECT',
    );

    expect(parsed.status).toEqual(['OPEN', 'DENIED']);
    expect(parsed.queue).toEqual(['STANDARD']);
    expect(parsed.type).toEqual(['AUTO', 'PROPERTY']);
    expect(parsed.flag).toEqual(['DUPLICATE_SUSPECT', 'INJURY_INDICATED']);

    const serialised = serialiseQueueUrl(
      makeState({
        status: ['DENIED', 'OPEN', 'OPEN'],
        queue: ['STANDARD', 'STANDARD'],
      }),
    );
    expect(serialised).toBe('?status=OPEN,DENIED&queue=STANDARD');
  });

  it('never throws on junk input', () => {
    const junkInputs = [
      '',
      '?',
      '???',
      '?q',
      '?=&&&',
      '?status=%',
      '?page=abc',
      '?page=-',
      '?sort=__proto__&dir=constructor',
      'not a query string',
      '?status=OPEN&status=IN_REVIEW',
      '?flag=,,',
    ];

    for (const junk of junkInputs) {
      expect(() => parseQueueUrl(junk)).not.toThrow();
      const parsed = parseQueueUrl(junk);
      expect(typeof parsed.q).toBe('string');
      expect(Array.isArray(parsed.status)).toBe(true);
      expect(Array.isArray(parsed.queue)).toBe(true);
      expect(Array.isArray(parsed.type)).toBe(true);
      expect(Array.isArray(parsed.flag)).toBe(true);
      expect(SORT_FIELDS).toContain(parsed.sort.field);
      expect(SORT_DIRECTIONS).toContain(parsed.sort.direction);
      expect(parsed.page).toBeGreaterThanOrEqual(1);
      expect(() => serialiseQueueUrl(parsed)).not.toThrow();
    }
  });
});
