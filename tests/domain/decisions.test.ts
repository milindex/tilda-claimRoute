import { describe, expect, it } from 'vitest';

import { applyDecision } from '@/domain/decisions';
import type { Claim, Decision, DecisionAction } from '@/domain/types';

import {
  deepFreeze,
  expectServiceError,
  first,
  makeClaim,
  makeDocument,
  makeFlag,
} from './helpers';

const NOW = '2026-12-17T12:00:00.000Z';
const META = { nextEntryNumber: 123, previousClaimSequence: 4 };

function baseClaim(overrides: Partial<Claim> = {}): Claim {
  return makeClaim({
    id: 'CLM-2026-0010',
    status: 'OPEN',
    queue: 'STANDARD',
    claimedAmount: 5000,
    reserveAmount: 5000,
    ...overrides,
  });
}

function decisionFor(
  action: DecisionAction,
  claim: Claim,
  overrides: Partial<Decision> = {},
): Decision {
  return {
    action,
    claimId: claim.id,
    expectedVersion: claim.version,
    ...overrides,
  };
}

describe('6.4 / 21.0 applyDecision — pure decision application', () => {
  it('does not mutate the input, increments version, sets updatedAt and writes REVIEW_STARTED', () => {
    const claim = deepFreeze(
      baseClaim({
        documents: [makeDocument()],
        flags: [makeFlag('INJURY_INDICATED')],
        routingReasons: ['Injury reported; routed to injury specialist.'],
      }),
    );
    const snapshot = structuredClone(claim);

    const result = applyDecision(claim, decisionFor('START_REVIEW', claim), NOW);

    expect(claim).toEqual(snapshot);
    expect(result.claim).not.toBe(claim);
    expect(result.claim).toMatchObject({
      status: 'IN_REVIEW',
      queue: 'STANDARD',
      reserveAmount: 5000,
      approvedAmount: null,
      denialReason: null,
      version: 2,
      updatedAt: NOW,
    });
    expect(result.entries).toHaveLength(1);
    expect(first(result.entries)).toEqual({
      id: 'AUD-000001',
      claimId: 'CLM-2026-0010',
      sequence: 1,
      action: 'REVIEW_STARTED',
      at: NOW,
      actor: 'Reviewer (simulated)',
      fromStatus: 'OPEN',
      toStatus: 'IN_REVIEW',
      fromQueue: 'STANDARD',
      toQueue: 'STANDARD',
      note: null,
      denialReason: null,
      approvedAmount: null,
    });
  });

  it('uses auditMeta for the audit entry id and per-claim sequence', () => {
    const claim = deepFreeze(baseClaim());
    const result = applyDecision(claim, decisionFor('START_REVIEW', claim), NOW, META);
    const entry = first(result.entries);

    expect(entry.id).toBe('AUD-000123');
    expect(entry.sequence).toBe(5);
  });

  it('REQUEST_INFO trims and stores the note, moves to INFO_REQUESTED and writes INFO_REQUESTED', () => {
    const claim = deepFreeze(baseClaim({ status: 'IN_REVIEW', version: 2 }));
    const result = applyDecision(
      claim,
      decisionFor('REQUEST_INFO', claim, { note: '  Please send photos of the damage.  ' }),
      NOW,
    );

    expect(result.claim).toMatchObject({
      status: 'INFO_REQUESTED',
      queue: 'STANDARD',
      reserveAmount: 5000,
      approvedAmount: null,
      denialReason: null,
      version: 3,
      updatedAt: NOW,
    });
    expect(first(result.entries)).toMatchObject({
      action: 'INFO_REQUESTED',
      actor: 'Reviewer (simulated)',
      fromStatus: 'IN_REVIEW',
      toStatus: 'INFO_REQUESTED',
      fromQueue: 'STANDARD',
      toQueue: 'STANDARD',
      note: 'Please send photos of the damage.',
      denialReason: null,
      approvedAmount: null,
    });
  });

  it('REQUEST_INFO rejects short, whitespace-only and missing notes with VALIDATION_FAILED', () => {
    const claim = deepFreeze(baseClaim({ status: 'IN_REVIEW' }));
    const invalidNotes: Array<Partial<Decision>> = [
      {},
      { note: '' },
      { note: '   ' },
      { note: '123456789' },
      { note: '  123456789  ' },
    ];

    for (const overrides of invalidNotes) {
      const error = expectServiceError(
        () => applyDecision(claim, decisionFor('REQUEST_INFO', claim, overrides), NOW),
        'VALIDATION_FAILED',
      );
      expect(error.message).toBe('Enter a note of at least 10 characters.');
    }

    const accepted = applyDecision(
      claim,
      decisionFor('REQUEST_INFO', claim, { note: '1234567890' }),
      NOW,
    );
    expect(accepted.claim.status).toBe('INFO_REQUESTED');
  });

  it('RECEIVE_INFO returns to IN_REVIEW, accepts an optional note and writes INFO_RECEIVED', () => {
    const claim = deepFreeze(baseClaim({ status: 'INFO_REQUESTED', version: 3 }));

    const withNote = applyDecision(
      claim,
      decisionFor('RECEIVE_INFO', claim, { note: '  Received the photos by email.  ' }),
      NOW,
    );
    expect(withNote.claim).toMatchObject({
      status: 'IN_REVIEW',
      queue: 'STANDARD',
      reserveAmount: 5000,
      version: 4,
      updatedAt: NOW,
    });
    expect(first(withNote.entries)).toMatchObject({
      action: 'INFO_RECEIVED',
      fromStatus: 'INFO_REQUESTED',
      toStatus: 'IN_REVIEW',
      fromQueue: 'STANDARD',
      toQueue: 'STANDARD',
      note: 'Received the photos by email.',
      denialReason: null,
      approvedAmount: null,
    });

    const withoutNote = applyDecision(claim, decisionFor('RECEIVE_INFO', claim), NOW);
    expect(withoutNote.claim.status).toBe('IN_REVIEW');
    expect(first(withoutNote.entries).note).toBeNull();

    const blankNote = applyDecision(
      claim,
      decisionFor('RECEIVE_INFO', claim, { note: '   ' }),
      NOW,
    );
    expect(first(blankNote.entries).note).toBeNull();
  });

  it('REROUTE sets the new queue and OPEN status and writes REROUTED with from/to queue', () => {
    const claim = deepFreeze(baseClaim({ status: 'IN_REVIEW', queue: 'STANDARD', version: 2 }));
    const result = applyDecision(
      claim,
      decisionFor('REROUTE', claim, {
        newQueue: 'INVESTIGATE',
        note: '  Needs a closer look by investigations.  ',
      }),
      NOW,
    );

    expect(result.claim).toMatchObject({
      status: 'OPEN',
      queue: 'INVESTIGATE',
      reserveAmount: 5000,
      version: 3,
      updatedAt: NOW,
    });
    expect(first(result.entries)).toMatchObject({
      action: 'REROUTED',
      fromStatus: 'IN_REVIEW',
      toStatus: 'OPEN',
      fromQueue: 'STANDARD',
      toQueue: 'INVESTIGATE',
      note: 'Needs a closer look by investigations.',
      denialReason: null,
      approvedAmount: null,
    });
  });

  it('REROUTE requires a new queue different from the current one and a note of at least 10 chars', () => {
    const claim = deepFreeze(baseClaim({ status: 'IN_REVIEW', queue: 'STANDARD' }));
    const validNote = 'This needs a different queue.';

    const missingQueue = expectServiceError(
      () => applyDecision(claim, decisionFor('REROUTE', claim, { note: validNote }), NOW),
      'VALIDATION_FAILED',
    );
    expect(missingQueue.message).toBe('Choose a new queue for this claim.');

    const sameQueue = expectServiceError(
      () =>
        applyDecision(
          claim,
          decisionFor('REROUTE', claim, { newQueue: 'STANDARD', note: validNote }),
          NOW,
        ),
      'VALIDATION_FAILED',
    );
    expect(sameQueue.message).toBe('Choose a different queue from the current one.');

    expectServiceError(
      () =>
        applyDecision(
          claim,
          decisionFor('REROUTE', claim, { newQueue: 'INVESTIGATE', note: 'too short' }),
          NOW,
        ),
      'VALIDATION_FAILED',
    );
    expectServiceError(
      () => applyDecision(claim, decisionFor('REROUTE', claim, { newQueue: 'INVESTIGATE' }), NOW),
      'VALIDATION_FAILED',
    );
  });

  it('APPROVE sets approvedAmount and reserveAmount equal to it and writes APPROVED with the amount', () => {
    const claim = deepFreeze(baseClaim({ status: 'IN_REVIEW', version: 2 }));
    const result = applyDecision(
      claim,
      decisionFor('APPROVE', claim, { approvedAmount: 4200 }),
      NOW,
    );

    expect(result.claim).toMatchObject({
      status: 'APPROVED',
      claimedAmount: 5000,
      approvedAmount: 4200,
      reserveAmount: 4200,
      denialReason: null,
      version: 3,
      updatedAt: NOW,
    });
    expect(first(result.entries)).toMatchObject({
      action: 'APPROVED',
      fromStatus: 'IN_REVIEW',
      toStatus: 'APPROVED',
      fromQueue: 'STANDARD',
      toQueue: 'STANDARD',
      note: null,
      denialReason: null,
      approvedAmount: 4200,
    });
  });

  it('APPROVE accepts the full claimed amount as the inclusive upper boundary', () => {
    const claim = deepFreeze(baseClaim({ status: 'IN_REVIEW' }));
    const result = applyDecision(
      claim,
      decisionFor('APPROVE', claim, { approvedAmount: 5000 }),
      NOW,
    );

    expect(result.claim.approvedAmount).toBe(5000);
    expect(result.claim.reserveAmount).toBe(5000);
  });

  it('APPROVE rejects missing, non-positive, non-integer and over-claimed amounts with VALIDATION_FAILED', () => {
    const claim = deepFreeze(baseClaim({ status: 'IN_REVIEW' }));
    const invalid: ReadonlyArray<readonly [number, string] | readonly [undefined, string]> = [
      [undefined, 'Enter the approved amount as a whole number of dollars.'],
      [0, 'Approved amount must be greater than $0.'],
      [-100, 'Approved amount must be greater than $0.'],
      [4200.5, 'Enter the approved amount as a whole number of dollars.'],
      [5001, 'Approved amount cannot be more than the claimed amount.'],
    ];

    for (const [approvedAmount, message] of invalid) {
      const overrides: Partial<Decision> = approvedAmount === undefined ? {} : { approvedAmount };
      const error = expectServiceError(
        () => applyDecision(claim, decisionFor('APPROVE', claim, overrides), NOW),
        'VALIDATION_FAILED',
      );
      expect(error.message).toBe(message);
    }
  });

  it('DENY sets denialReason, releases the reserve and clears approvedAmount, writing DENIED with reason', () => {
    const claim = deepFreeze(baseClaim({ status: 'IN_REVIEW', version: 2 }));
    const result = applyDecision(
      claim,
      decisionFor('DENY', claim, {
        denialReason: 'NOT_COVERED',
        note: '  The policy does not cover this type of loss.  ',
      }),
      NOW,
    );

    expect(result.claim).toMatchObject({
      status: 'DENIED',
      denialReason: 'NOT_COVERED',
      reserveAmount: 0,
      approvedAmount: null,
      version: 3,
      updatedAt: NOW,
    });
    expect(first(result.entries)).toMatchObject({
      action: 'DENIED',
      fromStatus: 'IN_REVIEW',
      toStatus: 'DENIED',
      fromQueue: 'STANDARD',
      toQueue: 'STANDARD',
      note: 'The policy does not cover this type of loss.',
      denialReason: 'NOT_COVERED',
      approvedAmount: null,
    });
  });

  it('DENY requires a denial reason and a note of at least 10 characters', () => {
    const claim = deepFreeze(baseClaim({ status: 'IN_REVIEW' }));
    const validNote = 'Denial explained to the claimant.';

    const missingReason = expectServiceError(
      () => applyDecision(claim, decisionFor('DENY', claim, { note: validNote }), NOW),
      'VALIDATION_FAILED',
    );
    expect(missingReason.message).toBe('Choose a denial reason.');

    const missingNote = expectServiceError(
      () => applyDecision(claim, decisionFor('DENY', claim, { denialReason: 'DUPLICATE' }), NOW),
      'VALIDATION_FAILED',
    );
    expect(missingNote.message).toBe('Enter a note of at least 10 characters.');

    expectServiceError(
      () =>
        applyDecision(
          claim,
          decisionFor('DENY', claim, { denialReason: 'POLICY_LAPSED', note: 'short' }),
          NOW,
        ),
      'VALIDATION_FAILED',
    );
  });

  it('ADD_NOTE keeps status, queue and reserve, increments version and writes NOTE_ADDED for non-terminal statuses', () => {
    for (const status of ['OPEN', 'IN_REVIEW', 'INFO_REQUESTED'] as const) {
      const claim = deepFreeze(baseClaim({ status, queue: 'STANDARD', version: 2 }));
      const result = applyDecision(
        claim,
        decisionFor('ADD_NOTE', claim, { note: '  Called claimant to confirm details.  ' }),
        NOW,
      );

      expect(result.claim).toMatchObject({
        status,
        queue: 'STANDARD',
        reserveAmount: 5000,
        approvedAmount: null,
        denialReason: null,
        version: 3,
        updatedAt: NOW,
      });
      expect(first(result.entries)).toMatchObject({
        action: 'NOTE_ADDED',
        fromStatus: status,
        toStatus: status,
        fromQueue: 'STANDARD',
        toQueue: 'STANDARD',
        note: 'Called claimant to confirm details.',
        denialReason: null,
        approvedAmount: null,
      });
    }
  });

  it('ADD_NOTE rejects notes under 10 characters or missing with VALIDATION_FAILED', () => {
    const claim = deepFreeze(baseClaim({ status: 'IN_REVIEW' }));
    const invalid: Array<Partial<Decision>> = [
      {},
      { note: '' },
      { note: '   123456789   ' },
      { note: 'short' },
    ];

    for (const overrides of invalid) {
      const error = expectServiceError(
        () => applyDecision(claim, decisionFor('ADD_NOTE', claim, overrides), NOW),
        'VALIDATION_FAILED',
      );
      expect(error.message).toBe('Enter a note of at least 10 characters.');
    }
  });

  it('throws VERSION_CONFLICT when expectedVersion does not match, before transition checks', () => {
    const claim = deepFreeze(baseClaim({ status: 'OPEN', version: 3 }));

    const stale = expectServiceError(
      () =>
        applyDecision(
          claim,
          { action: 'APPROVE', claimId: claim.id, expectedVersion: 2, approvedAmount: 100 },
          NOW,
        ),
      'VERSION_CONFLICT',
    );
    expect(stale.message).toBe(
      'This claim was updated by someone else. Refresh to see the latest version.',
    );

    expectServiceError(
      () =>
        applyDecision(
          claim,
          { action: 'APPROVE', claimId: claim.id, expectedVersion: 3, approvedAmount: 100 },
          NOW,
        ),
      'INVALID_TRANSITION',
    );
  });

  it('throws INVALID_TRANSITION for disallowed actions from the current status', () => {
    const openClaim = deepFreeze(baseClaim({ status: 'OPEN', version: 1 }));
    expectServiceError(
      () =>
        applyDecision(openClaim, decisionFor('APPROVE', openClaim, { approvedAmount: 100 }), NOW),
      'INVALID_TRANSITION',
    );
    expectServiceError(
      () =>
        applyDecision(
          openClaim,
          decisionFor('REQUEST_INFO', openClaim, { note: '1234567890' }),
          NOW,
        ),
      'INVALID_TRANSITION',
    );

    const infoClaim = deepFreeze(baseClaim({ status: 'INFO_REQUESTED' }));
    expectServiceError(
      () =>
        applyDecision(infoClaim, decisionFor('APPROVE', infoClaim, { approvedAmount: 100 }), NOW),
      'INVALID_TRANSITION',
    );

    const approvedClaim = deepFreeze(
      baseClaim({ status: 'APPROVED', approvedAmount: 5000, reserveAmount: 5000 }),
    );
    expectServiceError(
      () =>
        applyDecision(
          approvedClaim,
          decisionFor('ADD_NOTE', approvedClaim, { note: '1234567890' }),
          NOW,
        ),
      'INVALID_TRANSITION',
    );
  });

  it('maintains the reserve invariant (5.4) for every resulting status', () => {
    const openClaim = deepFreeze(baseClaim({ status: 'OPEN' }));
    const inReview = applyDecision(openClaim, decisionFor('START_REVIEW', openClaim), NOW).claim;
    expect(inReview.status).toBe('IN_REVIEW');
    expect(inReview.reserveAmount).toBe(inReview.claimedAmount);
    expect(inReview.approvedAmount).toBeNull();
    expect(inReview.denialReason).toBeNull();

    const inReviewClaim = deepFreeze(baseClaim({ status: 'IN_REVIEW' }));
    const approved = applyDecision(
      inReviewClaim,
      decisionFor('APPROVE', inReviewClaim, { approvedAmount: 3500 }),
      NOW,
    ).claim;
    expect(approved.status).toBe('APPROVED');
    expect(approved.approvedAmount).toBe(3500);
    expect(approved.reserveAmount).toBe(approved.approvedAmount);
    expect(approved.denialReason).toBeNull();

    const denied = applyDecision(
      inReviewClaim,
      decisionFor('DENY', inReviewClaim, {
        denialReason: 'EXCLUSION_APPLIES',
        note: 'Exclusion applies to this loss.',
      }),
      NOW,
    ).claim;
    expect(denied.status).toBe('DENIED');
    expect(denied.reserveAmount).toBe(0);
    expect(denied.approvedAmount).toBeNull();
    expect(denied.denialReason).toBe('EXCLUSION_APPLIES');

    const rerouted = applyDecision(
      inReviewClaim,
      decisionFor('REROUTE', inReviewClaim, {
        newQueue: 'FAST_TRACK',
        note: 'Reroute after triage check.',
      }),
      NOW,
    ).claim;
    expect(rerouted.status).toBe('OPEN');
    expect(rerouted.queue).toBe('FAST_TRACK');
    expect(rerouted.reserveAmount).toBe(rerouted.claimedAmount);
    expect(rerouted.approvedAmount).toBeNull();
    expect(rerouted.denialReason).toBeNull();

    const infoClaim = deepFreeze(baseClaim({ status: 'INFO_REQUESTED' }));
    const noted = applyDecision(
      infoClaim,
      decisionFor('ADD_NOTE', infoClaim, { note: 'A note with enough characters.' }),
      NOW,
    ).claim;
    expect(noted.status).toBe('INFO_REQUESTED');
    expect(noted.reserveAmount).toBe(noted.claimedAmount);
    expect(noted.approvedAmount).toBeNull();
    expect(noted.denialReason).toBeNull();
  });
});
