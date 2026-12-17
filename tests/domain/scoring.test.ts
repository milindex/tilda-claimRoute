import { describe, expect, it } from 'vitest';

import { AGE_POINTS_CAP, FLAG_POINTS, priorityScore } from '@/domain/scoring';
import type { Claim, Flag } from '@/domain/types';

import { makeFlag } from './helpers';

const NOW = new Date('2026-12-17T00:00:00.000Z');

function scoreInput(flags: Flag[], reportedAt: string): Pick<Claim, 'flags' | 'reportedAt'> {
  return { flags, reportedAt };
}

describe('21.7 / 21.13 priorityScore', () => {
  it('returns 0 for a claim with no flags and age 0', () => {
    const score = priorityScore(scoreInput([], '2026-12-17T00:00:00.000Z'), NOW);

    expect(score).toEqual({
      total: 0,
      flagPoints: 0,
      agePoints: 0,
      ageDays: 0,
    });
  });

  it('caps age points at 60 for a HIGH flag claim aged 61 days', () => {
    const score = priorityScore(
      scoreInput([makeFlag('INJURY_INDICATED')], '2026-10-17T00:00:00.000Z'),
      NOW,
    );

    expect(score).toEqual({
      total: 90,
      flagPoints: 30,
      agePoints: 60,
      ageDays: 61,
    });
  });

  it('adds HIGH and MEDIUM flag points with age 10 (55 total)', () => {
    const score = priorityScore(
      scoreInput(
        [makeFlag('DUPLICATE_SUSPECT'), makeFlag('AMOUNT_OUTLIER')],
        '2026-12-07T00:00:00.000Z',
      ),
      NOW,
    );

    expect(score).toEqual({
      total: 55,
      flagPoints: 45,
      agePoints: 10,
      ageDays: 10,
    });
  });

  it('treats a reportedAt in the future relative to now as ageDays 0', () => {
    const score = priorityScore(
      scoreInput([makeFlag('INJURY_INDICATED')], '2026-12-18T00:00:00.000Z'),
      NOW,
    );

    expect(score).toEqual({
      total: 30,
      flagPoints: 30,
      agePoints: 0,
      ageDays: 0,
    });
  });

  it('exposes the documented FLAG_POINTS values and AGE_POINTS_CAP', () => {
    expect(FLAG_POINTS).toEqual({ HIGH: 30, MEDIUM: 15, LOW: 5 });
    expect(AGE_POINTS_CAP).toBe(60);

    const lowScore = priorityScore(
      scoreInput([makeFlag('EARLY_CLAIM', { severity: 'LOW' })], '2026-12-17T00:00:00.000Z'),
      NOW,
    );
    expect(lowScore.flagPoints).toBe(5);
    expect(lowScore.total).toBe(5);
  });

  it('counts ageDays in whole days (floored)', () => {
    // 35 hours before NOW is 1 whole day.
    const score = priorityScore(scoreInput([], '2026-12-15T13:00:00.000Z'), NOW);

    expect(score.ageDays).toBe(1);
    expect(score.agePoints).toBe(1);
    expect(score.total).toBe(1);
  });
});
