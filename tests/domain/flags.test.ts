import { describe, expect, it } from 'vitest';

import { AMOUNT_RANGE } from '@/domain/constants';
import { computeFlags, type FlagContext } from '@/domain/flags';
import type { Claim } from '@/domain/types';

import { first, makeClaim, makeDocument } from './helpers';

function makeContext(overrides: Partial<FlagContext> = {}): FlagContext {
  return {
    policyStartDate: '2024-01-01',
    otherOpenClaims: [],
    medianAmountForType: AMOUNT_RANGE.AUTO.median,
    ...overrides,
  };
}

function codes(claim: Claim, context: Partial<FlagContext> = {}): string[] {
  return computeFlags(claim, makeContext(context)).map((flag) => flag.code);
}

describe('6.1 computeFlags — flag rules F1-F6', () => {
  it('F1 flags a later-reported claim when another open claim has an incident within 3 days (asymmetric, DECISIONS S17)', () => {
    const original = makeClaim({
      id: 'CLM-2026-0001',
      incidentDate: '2026-11-30',
      reportedAt: '2026-12-01T09:00:00.000Z',
    });
    const later = makeClaim({
      id: 'CLM-2026-0002',
      incidentDate: '2026-12-01',
      reportedAt: '2026-12-02T10:00:00.000Z',
    });

    const laterFlags = computeFlags(later, makeContext({ otherOpenClaims: [original] }));
    expect(laterFlags).toEqual([
      {
        code: 'DUPLICATE_SUSPECT',
        severity: 'HIGH',
        label: 'Possible duplicate',
        detail: 'Another open claim on this policy has an incident date within 3 days.',
      },
    ]);

    // The earlier-reported original claim is not treated as a duplicate of the later claim.
    expect(computeFlags(original, makeContext({ otherOpenClaims: [later] }))).toEqual([]);

    // A claim is never compared against itself.
    expect(computeFlags(later, makeContext({ otherOpenClaims: [later] }))).toEqual([]);
  });

  it('F1 includes the <= 3 day boundary and ignores differences greater than 3 days', () => {
    const original = makeClaim({
      id: 'CLM-2026-0001',
      incidentDate: '2026-12-01',
      reportedAt: '2026-12-01T09:00:00.000Z',
    });
    const threeDaysLater = makeClaim({
      id: 'CLM-2026-0002',
      incidentDate: '2026-12-04',
      reportedAt: '2026-12-05T09:00:00.000Z',
    });
    const fourDaysLater = makeClaim({
      id: 'CLM-2026-0002',
      incidentDate: '2026-12-05',
      reportedAt: '2026-12-06T09:00:00.000Z',
    });

    expect(codes(threeDaysLater, { otherOpenClaims: [original] })).toContain('DUPLICATE_SUSPECT');
    expect(codes(fourDaysLater, { otherOpenClaims: [original] })).not.toContain(
      'DUPLICATE_SUSPECT',
    );
  });

  it('F1 breaks equal reportedAt ties by claim id (higher id is the later claim)', () => {
    const lowerId = makeClaim({
      id: 'CLM-2026-0001',
      incidentDate: '2026-12-01',
      reportedAt: '2026-12-02T10:00:00.000Z',
    });
    const higherId = makeClaim({
      id: 'CLM-2026-0002',
      incidentDate: '2026-12-02',
      reportedAt: '2026-12-02T10:00:00.000Z',
    });

    expect(codes(higherId, { otherOpenClaims: [lowerId] })).toContain('DUPLICATE_SUSPECT');
    expect(codes(lowerId, { otherOpenClaims: [higherId] })).not.toContain('DUPLICATE_SUSPECT');
  });

  it('F2 flags a claim reported less than 30 days after policy start, including the day count', () => {
    const policyStartDate = '2026-01-01';
    const early = makeClaim({
      reportedAt: '2026-01-30T10:00:00.000Z', // 29 whole days
    });
    const flags = computeFlags(early, makeContext({ policyStartDate }));

    expect(flags).toEqual([
      {
        code: 'EARLY_CLAIM',
        severity: 'MEDIUM',
        label: 'Early claim',
        detail: 'Reported 29 days after the policy started.',
      },
    ]);

    expect(
      codes(makeClaim({ reportedAt: '2026-01-01T12:00:00.000Z' }), { policyStartDate }),
    ).toContain('EARLY_CLAIM');
  });

  it('F2 is false at the 30-day boundary and beyond', () => {
    const policyStartDate = '2026-01-01';
    const exactly30 = makeClaim({ reportedAt: '2026-01-31T00:00:00.000Z' });
    const day31 = makeClaim({ reportedAt: '2026-02-01T10:00:00.000Z' });

    expect(codes(exactly30, { policyStartDate })).not.toContain('EARLY_CLAIM');
    expect(codes(day31, { policyStartDate })).not.toContain('EARLY_CLAIM');
  });

  it('F3 flags an amount greater than 3 times the type median and formats the amount/type in the detail', () => {
    const claim = makeClaim({
      type: 'PROPERTY',
      claimedAmount: 52000,
      documents: [makeDocument()],
    });
    const flags = computeFlags(claim, makeContext({ medianAmountForType: 15000 }));

    expect(flags).toEqual([
      {
        code: 'AMOUNT_OUTLIER',
        severity: 'MEDIUM',
        label: 'Unusually high amount',
        detail: 'Claimed $52,000 is more than 3 times the typical property claim.',
      },
    ]);

    const autoJustAbove = makeClaim({
      type: 'AUTO',
      claimedAmount: 12001,
      documents: [makeDocument()],
    });
    const autoFlag = first(
      computeFlags(autoJustAbove, makeContext({ medianAmountForType: 4000 })).filter(
        (flag) => flag.code === 'AMOUNT_OUTLIER',
      ),
    );
    expect(autoFlag.detail).toBe('Claimed $12,001 is more than 3 times the typical auto claim.');
  });

  it('F3 is false when the amount equals exactly 3 times the median', () => {
    const claim = makeClaim({
      type: 'AUTO',
      claimedAmount: 12000,
      documents: [makeDocument()],
    });

    expect(codes(claim, { medianAmountForType: 4000 })).not.toContain('AMOUNT_OUTLIER');
  });

  it('F4 flags >= $2,000 claims with no documents, and is false with documents or below the threshold', () => {
    const noDocsAtThreshold = makeClaim({ claimedAmount: 2000, documents: [] });
    const flags = computeFlags(noDocsAtThreshold, makeContext());
    expect(flags).toEqual([
      {
        code: 'DOCUMENT_MISSING',
        severity: 'MEDIUM',
        label: 'No documents attached',
        detail: 'Claims of this size need at least one supporting document.',
      },
    ]);

    const withDocAtThreshold = makeClaim({ claimedAmount: 2000, documents: [makeDocument()] });
    expect(codes(withDocAtThreshold)).not.toContain('DOCUMENT_MISSING');

    const noDocsBelowThreshold = makeClaim({ claimedAmount: 1999, documents: [] });
    expect(codes(noDocsBelowThreshold)).not.toContain('DOCUMENT_MISSING');
  });

  it('F5 flags a document whose extracted incident date differs from the claim incident date', () => {
    const claim = makeClaim({
      incidentDate: '2026-12-01',
      documents: [makeDocument({ extractedIncidentDate: '2026-11-30' })],
    });
    const flags = computeFlags(claim, makeContext());

    expect(flags).toEqual([
      {
        code: 'DOCUMENT_MISMATCH',
        severity: 'HIGH',
        label: 'Document date mismatch',
        detail: 'A supporting document shows a different incident date.',
      },
    ]);
  });

  it('F5 is false when extracted dates are null or match the claim incident date', () => {
    const nullIssue = makeClaim({
      incidentDate: '2026-12-01',
      documents: [makeDocument({ extractedIncidentDate: null })],
    });
    const matching = makeClaim({
      incidentDate: '2026-12-01',
      documents: [makeDocument({ extractedIncidentDate: '2026-12-01' })],
    });

    expect(codes(nullIssue)).not.toContain('DOCUMENT_MISMATCH');
    expect(codes(matching)).not.toContain('DOCUMENT_MISMATCH');
  });

  it('F6 flags an injury and is false when no injury is indicated', () => {
    const injured = makeClaim({ injuryIndicated: true });
    const flags = computeFlags(injured, makeContext());

    expect(flags).toEqual([
      {
        code: 'INJURY_INDICATED',
        severity: 'HIGH',
        label: 'Injury reported',
        detail: 'The claim states that someone was injured.',
      },
    ]);

    expect(codes(makeClaim({ injuryIndicated: false }))).not.toContain('INJURY_INDICATED');
  });

  it('sorts flags by severity (HIGH before MEDIUM before LOW) and then FLAG_CODES order', () => {
    const original = makeClaim({
      id: 'CLM-2026-0001',
      incidentDate: '2026-11-30',
      reportedAt: '2026-12-01T09:00:00.000Z',
    });
    const allHighMediumFlags = makeClaim({
      id: 'CLM-2026-0002',
      type: 'PROPERTY',
      incidentDate: '2026-12-01',
      reportedAt: '2026-12-02T10:00:00.000Z',
      claimedAmount: 52000,
      injuryIndicated: true,
      documents: [makeDocument({ extractedIncidentDate: '2026-11-30' })],
    });

    const flags = computeFlags(
      allHighMediumFlags,
      makeContext({
        policyStartDate: '2026-11-20',
        otherOpenClaims: [original],
        medianAmountForType: 15000,
      }),
    );

    expect(flags.map((flag) => flag.code)).toEqual([
      'DUPLICATE_SUSPECT',
      'DOCUMENT_MISMATCH',
      'INJURY_INDICATED',
      'EARLY_CLAIM',
      'AMOUNT_OUTLIER',
    ]);
    expect(flags.map((flag) => flag.severity)).toEqual([
      'HIGH',
      'HIGH',
      'HIGH',
      'MEDIUM',
      'MEDIUM',
    ]);

    // Same severity (MEDIUM): FLAG_CODES order puts AMOUNT_OUTLIER before DOCUMENT_MISSING.
    const mediumOrderClaim = makeClaim({
      type: 'PROPERTY',
      claimedAmount: 52000,
      documents: [],
    });
    expect(
      computeFlags(mediumOrderClaim, makeContext({ medianAmountForType: 15000 })).map(
        (flag) => flag.code,
      ),
    ).toEqual(['AMOUNT_OUTLIER', 'DOCUMENT_MISSING']);
  });

  it('never uses the word "fraud" in any flag label or detail (case-insensitive)', () => {
    const duplicate = makeClaim({
      id: 'CLM-2026-0001',
      incidentDate: '2026-11-30',
      reportedAt: '2026-12-01T09:00:00.000Z',
    });
    const allFlagsClaim = makeClaim({
      id: 'CLM-2026-0002',
      type: 'PROPERTY',
      incidentDate: '2026-12-01',
      reportedAt: '2026-12-02T10:00:00.000Z',
      claimedAmount: 52000,
      injuryIndicated: true,
      documents: [makeDocument({ extractedIncidentDate: '2026-11-30' })],
    });
    const missingDocsClaim = makeClaim({
      type: 'PROPERTY',
      claimedAmount: 52000,
      documents: [],
    });

    const allFlags = [
      ...computeFlags(
        allFlagsClaim,
        makeContext({
          policyStartDate: '2026-11-20',
          otherOpenClaims: [duplicate],
          medianAmountForType: 15000,
        }),
      ),
      ...computeFlags(missingDocsClaim, makeContext({ medianAmountForType: 15000 })),
    ];

    expect(allFlags.length).toBeGreaterThan(0);
    for (const flag of allFlags) {
      expect(flag.label).not.toMatch(/fraud/i);
      expect(flag.detail).not.toMatch(/fraud/i);
    }
  });
});
