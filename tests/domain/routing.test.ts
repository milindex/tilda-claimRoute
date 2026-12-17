import { describe, expect, it } from 'vitest';

import { FIXTURE_CLAIMS } from '@/data/fixtures';
import { routeClaim } from '@/domain/routing';
import type { FlagCode } from '@/domain/types';

import { makeClaim, makeFlag } from './helpers';

function flagsFor(...codes: FlagCode[]) {
  return codes.map((code) => makeFlag(code));
}

describe('6.2 routeClaim — queue routing rules', () => {
  it('routes a duplicate-flagged claim to INVESTIGATE even when an injury flag is present', () => {
    const claim = makeClaim({ claimedAmount: 6400, type: 'AUTO' });
    const result = routeClaim(claim, flagsFor('DUPLICATE_SUSPECT', 'INJURY_INDICATED'));

    expect(result).toEqual({
      queue: 'INVESTIGATE',
      reasons: ['Possible duplicate of an open claim on this policy.'],
    });
  });

  it('routes an injury-flagged claim with no duplicate to SPECIALIST_INJURY', () => {
    const claim = makeClaim({ claimedAmount: 6400, type: 'AUTO' });
    const result = routeClaim(claim, flagsFor('INJURY_INDICATED'));

    expect(result).toEqual({
      queue: 'SPECIALIST_INJURY',
      reasons: ['Injury reported; routed to injury specialist.'],
    });
  });

  it('routes an EARLY_CLAIM-only claim of $800 to STANDARD with the flag reason', () => {
    const claim = makeClaim({ claimedAmount: 800, type: 'AUTO' });
    const result = routeClaim(claim, flagsFor('EARLY_CLAIM'));

    expect(result).toEqual({
      queue: 'STANDARD',
      reasons: ['Flagged for standard review: Early claim.'],
    });
  });

  it('routes a claim with no flags and amount $1,200 to FAST_TRACK', () => {
    const claim = makeClaim({ claimedAmount: 1200, type: 'AUTO' });
    const result = routeClaim(claim, []);

    expect(result).toEqual({
      queue: 'FAST_TRACK',
      reasons: ['Low amount, no flags.'],
    });
  });

  it('routes a claim with no flags and amount exactly $1,500 to FAST_TRACK (inclusive boundary)', () => {
    const claim = makeClaim({ claimedAmount: 1500, type: 'AUTO' });
    const result = routeClaim(claim, []);

    expect(result).toEqual({
      queue: 'FAST_TRACK',
      reasons: ['Low amount, no flags.'],
    });
  });

  it('routes a claim with no flags and amount $1,501 to STANDARD with the amount reason', () => {
    const claim = makeClaim({ claimedAmount: 1501, type: 'AUTO' });
    const result = routeClaim(claim, []);

    expect(result).toEqual({
      queue: 'STANDARD',
      reasons: ['Amount above fast-track limit of $1,500.'],
    });
  });

  it('routes EARLY_CLAIM plus AMOUNT_OUTLIER to INVESTIGATE with both reasons', () => {
    const claim = makeClaim({ claimedAmount: 19500, type: 'AUTO' });
    const result = routeClaim(claim, flagsFor('EARLY_CLAIM', 'AMOUNT_OUTLIER'));

    expect(result).toEqual({
      queue: 'INVESTIGATE',
      reasons: [
        'Claim reported within 30 days of the policy start.',
        'Claimed amount is more than 3 times the typical auto claim.',
      ],
    });
  });

  it('adds the amount reason before flag reasons for a high-amount STANDARD claim', () => {
    const claim = makeClaim({ claimedAmount: 2300, type: 'PROPERTY' });
    const result = routeClaim(claim, flagsFor('DOCUMENT_MISSING'));

    expect(result).toEqual({
      queue: 'STANDARD',
      reasons: [
        'Amount above fast-track limit of $1,500.',
        'Flagged for standard review: No documents attached.',
      ],
    });
  });

  it('matches every fixture claim’s authored queue and routing reasons', () => {
    expect(FIXTURE_CLAIMS).toHaveLength(12);
    for (const fixture of FIXTURE_CLAIMS) {
      expect(routeClaim(fixture, fixture.flags)).toEqual({
        queue: fixture.queue,
        reasons: fixture.routingReasons,
      });
    }
  });
});
