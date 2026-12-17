import { describe, expect, it } from 'vitest';

import { createAuditEntry } from '@/domain/audit';
import { REPORT_WINDOW_DAYS, buildReport, type ReportClaim } from '@/domain/reports';
import type { AuditAction, AuditEntry } from '@/domain/types';

import { deepFreeze } from './helpers';

const NOW = new Date('2026-12-17T15:30:00.000Z');

const EXPECTED_DATES = [
  '2026-12-04',
  '2026-12-05',
  '2026-12-06',
  '2026-12-07',
  '2026-12-08',
  '2026-12-09',
  '2026-12-10',
  '2026-12-11',
  '2026-12-12',
  '2026-12-13',
  '2026-12-14',
  '2026-12-15',
  '2026-12-16',
  '2026-12-17',
];

let nextAuditNumber = 1;

function reportClaim(overrides: Pick<ReportClaim, 'id'> & Partial<ReportClaim>): ReportClaim {
  return {
    id: overrides.id,
    status: overrides.status ?? 'OPEN',
    queue: overrides.queue ?? 'STANDARD',
    denialReason: overrides.denialReason ?? null,
    reportedAt: overrides.reportedAt ?? '2026-12-15T12:00:00.000Z',
  };
}

function auditEntry(claimId: string, action: AuditAction, at: string): AuditEntry {
  const entryNumber = nextAuditNumber;
  nextAuditNumber += 1;
  return createAuditEntry({
    entryNumber,
    claimId,
    sequence: 1,
    action,
    at,
    fromStatus: null,
    toStatus: null,
    fromQueue: null,
    toQueue: null,
  });
}

describe('21.9 / 21.13 buildReport — decisionsPerDay', () => {
  it('covers exactly 14 UTC days ending on now’s UTC date, oldest first and zero-filled', () => {
    const report = buildReport([], [], NOW);

    expect(REPORT_WINDOW_DAYS).toBe(14);
    expect(report.decisionsPerDay).toHaveLength(14);
    expect(report.decisionsPerDay.map((row) => row.date)).toEqual(EXPECTED_DATES);
    for (const row of report.decisionsPerDay) {
      expect(row).toEqual({
        date: row.date,
        approved: 0,
        denied: 0,
        rerouted: 0,
        infoRequested: 0,
      });
    }

    const nextDay = buildReport([], [], new Date('2026-12-18T00:00:00.000Z'));
    expect(nextDay.decisionsPerDay.map((row) => row.date)).toEqual([
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
    ]);
  });

  it('counts only APPROVED, DENIED, REROUTED and INFO_REQUESTED entries inside the window by UTC date', () => {
    const entries: AuditEntry[] = [
      auditEntry('CLM-2026-0001', 'APPROVED', '2026-12-17T01:00:00.000Z'),
      auditEntry('CLM-2026-0001', 'DENIED', '2026-12-17T23:59:59.000Z'),
      auditEntry('CLM-2026-0001', 'REROUTED', '2026-12-16T12:00:00.000Z'),
      auditEntry('CLM-2026-0001', 'INFO_REQUESTED', '2026-12-15T12:00:00.000Z'),
      // 00:30+02:00 is 22:30 UTC on the previous day.
      auditEntry('CLM-2026-0001', 'INFO_REQUESTED', '2026-12-17T00:30:00+02:00'),
      // Non-decision actions are excluded.
      auditEntry('CLM-2026-0001', 'NOTE_ADDED', '2026-12-17T10:00:00.000Z'),
      auditEntry('CLM-2026-0001', 'REVIEW_STARTED', '2026-12-17T10:00:00.000Z'),
      auditEntry('CLM-2026-0001', 'ROUTED', '2026-12-17T10:00:00.000Z'),
      auditEntry('CLM-2026-0001', 'INFO_RECEIVED', '2026-12-17T10:00:00.000Z'),
      auditEntry('CLM-2026-0001', 'CLAIM_OPENED', '2026-12-17T10:00:00.000Z'),
      // Outside the 14-day window (before 2026-12-04 or after 2026-12-17).
      auditEntry('CLM-2026-0001', 'APPROVED', '2026-12-03T23:59:59.000Z'),
      auditEntry('CLM-2026-0001', 'APPROVED', '2026-12-18T00:00:00.000Z'),
    ];

    const report = buildReport([], entries, NOW);
    const byDate = new Map(report.decisionsPerDay.map((row) => [row.date, row]));

    expect(byDate.get('2026-12-17')).toEqual({
      date: '2026-12-17',
      approved: 1,
      denied: 1,
      rerouted: 0,
      infoRequested: 0,
    });
    expect(byDate.get('2026-12-16')).toEqual({
      date: '2026-12-16',
      approved: 0,
      denied: 0,
      rerouted: 1,
      infoRequested: 1,
    });
    expect(byDate.get('2026-12-15')).toEqual({
      date: '2026-12-15',
      approved: 0,
      denied: 0,
      rerouted: 0,
      infoRequested: 1,
    });

    const totals = report.decisionsPerDay.reduce(
      (sum, row) => ({
        approved: sum.approved + row.approved,
        denied: sum.denied + row.denied,
        rerouted: sum.rerouted + row.rerouted,
        infoRequested: sum.infoRequested + row.infoRequested,
      }),
      { approved: 0, denied: 0, rerouted: 0, infoRequested: 0 },
    );

    expect(totals).toEqual({ approved: 1, denied: 1, rerouted: 1, infoRequested: 2 });
    expect(byDate.get('2026-12-14')).toEqual({
      date: '2026-12-14',
      approved: 0,
      denied: 0,
      rerouted: 0,
      infoRequested: 0,
    });
  });
});

describe('21.9 / 21.13 buildReport — approval rate, median and counts', () => {
  it('computes approvalRatePercent rounded to one decimal and returns null when there are no decisions', () => {
    const oneApprovedTwoDenied = [
      reportClaim({ id: 'CLM-2026-0001', status: 'APPROVED' }),
      reportClaim({ id: 'CLM-2026-0002', status: 'DENIED', denialReason: 'DUPLICATE' }),
      reportClaim({ id: 'CLM-2026-0003', status: 'DENIED', denialReason: 'NOT_COVERED' }),
    ];
    expect(buildReport(oneApprovedTwoDenied, [], NOW).approvalRatePercent).toBe(33.3);

    const twoApprovedOneDenied = [
      reportClaim({ id: 'CLM-2026-0001', status: 'APPROVED' }),
      reportClaim({ id: 'CLM-2026-0002', status: 'APPROVED' }),
      reportClaim({ id: 'CLM-2026-0003', status: 'DENIED', denialReason: 'POLICY_LAPSED' }),
    ];
    expect(buildReport(twoApprovedOneDenied, [], NOW).approvalRatePercent).toBe(66.7);

    const noDecidedClaims = [
      reportClaim({ id: 'CLM-2026-0001', status: 'OPEN' }),
      reportClaim({ id: 'CLM-2026-0002', status: 'IN_REVIEW' }),
      reportClaim({ id: 'CLM-2026-0003', status: 'INFO_REQUESTED' }),
    ];
    expect(buildReport(noDecidedClaims, [], NOW).approvalRatePercent).toBeNull();
    expect(buildReport([], [], NOW).approvalRatePercent).toBeNull();
  });

  it('computes medianHoursToFirstDecision for an odd count using the earliest decision entry per claim', () => {
    const claims = [
      reportClaim({ id: 'CLM-2026-0001', reportedAt: '2026-12-17T00:00:00.000Z' }),
      reportClaim({ id: 'CLM-2026-0002', reportedAt: '2026-12-17T00:00:00.000Z' }),
      reportClaim({ id: 'CLM-2026-0003', reportedAt: '2026-12-17T00:00:00.000Z' }),
    ];
    const audit = [
      auditEntry('CLM-2026-0001', 'REVIEW_STARTED', '2026-12-17T01:00:00.000Z'),
      auditEntry('CLM-2026-0001', 'INFO_REQUESTED', '2026-12-17T02:00:00.000Z'),
      auditEntry('CLM-2026-0001', 'APPROVED', '2026-12-17T05:00:00.000Z'),
      auditEntry('CLM-2026-0002', 'APPROVED', '2026-12-17T10:00:00.000Z'),
      auditEntry('CLM-2026-0003', 'REROUTED', '2026-12-17T06:00:00.000Z'),
    ];

    expect(buildReport(claims, audit, NOW).medianHoursToFirstDecision).toBe(6);
  });

  it('computes medianHoursToFirstDecision for an even count as the average of the two middle values', () => {
    const claims = [
      reportClaim({ id: 'CLM-2026-0001', reportedAt: '2026-12-17T00:00:00.000Z' }),
      reportClaim({ id: 'CLM-2026-0002', reportedAt: '2026-12-17T00:00:00.000Z' }),
      reportClaim({ id: 'CLM-2026-0003', reportedAt: '2026-12-17T00:00:00.000Z' }),
      reportClaim({ id: 'CLM-2026-0004', reportedAt: '2026-12-17T00:00:00.000Z' }),
    ];
    const audit = [
      auditEntry('CLM-2026-0001', 'INFO_REQUESTED', '2026-12-17T02:00:00.000Z'),
      auditEntry('CLM-2026-0001', 'APPROVED', '2026-12-18T06:00:00.000Z'),
      auditEntry('CLM-2026-0002', 'APPROVED', '2026-12-17T10:00:00.000Z'),
      auditEntry('CLM-2026-0003', 'REROUTED', '2026-12-17T06:00:00.000Z'),
      auditEntry('CLM-2026-0004', 'DENIED', '2026-12-18T00:00:00.000Z'),
    ];

    expect(buildReport(claims, audit, NOW).medianHoursToFirstDecision).toBe(8);
  });

  it('returns null medianHoursToFirstDecision when there are no decision entries for known claims', () => {
    const claims = [reportClaim({ id: 'CLM-2026-0001', reportedAt: '2026-12-17T00:00:00.000Z' })];
    const nonDecisionAudit = [
      auditEntry('CLM-2026-0001', 'CLAIM_OPENED', '2026-12-17T00:00:00.000Z'),
      auditEntry('CLM-2026-0001', 'ROUTED', '2026-12-17T00:01:00.000Z'),
      auditEntry('CLM-2026-0001', 'REVIEW_STARTED', '2026-12-17T01:00:00.000Z'),
      auditEntry('CLM-2026-0001', 'NOTE_ADDED', '2026-12-17T02:00:00.000Z'),
      auditEntry('CLM-2026-0001', 'INFO_RECEIVED', '2026-12-17T03:00:00.000Z'),
      auditEntry('CLM-2026-9999', 'APPROVED', '2026-12-17T05:00:00.000Z'),
    ];

    expect(buildReport(claims, nonDecisionAudit, NOW).medianHoursToFirstDecision).toBeNull();
    expect(buildReport(claims, [], NOW).medianHoursToFirstDecision).toBeNull();
  });

  it('zero-fills byQueue, byStatus and denialReasons and counts denied claims by reason', () => {
    const claims = [
      reportClaim({
        id: 'CLM-2026-0001',
        status: 'DENIED',
        queue: 'STANDARD',
        denialReason: 'NOT_COVERED',
      }),
      reportClaim({
        id: 'CLM-2026-0002',
        status: 'DENIED',
        queue: 'FAST_TRACK',
        denialReason: 'NOT_COVERED',
      }),
      reportClaim({
        id: 'CLM-2026-0003',
        status: 'DENIED',
        queue: 'STANDARD',
        denialReason: 'DUPLICATE',
      }),
      reportClaim({ id: 'CLM-2026-0004', status: 'OPEN', queue: 'STANDARD' }),
      reportClaim({ id: 'CLM-2026-0005', status: 'APPROVED', queue: 'STANDARD' }),
    ];

    const report = buildReport(claims, [], NOW);

    expect(report.byQueue).toEqual({
      FAST_TRACK: 1,
      STANDARD: 4,
      SPECIALIST_INJURY: 0,
      INVESTIGATE: 0,
    });
    expect(report.byStatus).toEqual({
      OPEN: 1,
      IN_REVIEW: 0,
      INFO_REQUESTED: 0,
      APPROVED: 1,
      DENIED: 3,
    });
    expect(report.denialReasons).toEqual({
      NOT_COVERED: 2,
      POLICY_LAPSED: 0,
      DUPLICATE: 1,
      INSUFFICIENT_EVIDENCE: 0,
      EXCLUSION_APPLIES: 0,
    });
  });

  it('returns zeros, 14 zero rows and nulls for empty input', () => {
    const report = buildReport([], [], NOW);

    expect(report).toEqual({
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
      decisionsPerDay: EXPECTED_DATES.map((date) => ({
        date,
        approved: 0,
        denied: 0,
        rerouted: 0,
        infoRequested: 0,
      })),
      denialReasons: {
        NOT_COVERED: 0,
        POLICY_LAPSED: 0,
        DUPLICATE: 0,
        INSUFFICIENT_EVIDENCE: 0,
        EXCLUSION_APPLIES: 0,
      },
      approvalRatePercent: null,
      medianHoursToFirstDecision: null,
    });
  });

  it('is pure and does not mutate the input claims or audit entries', () => {
    const claims = deepFreeze([
      reportClaim({
        id: 'CLM-2026-0001',
        status: 'APPROVED',
        queue: 'STANDARD',
        reportedAt: '2026-12-17T00:00:00.000Z',
      }),
      reportClaim({
        id: 'CLM-2026-0002',
        status: 'DENIED',
        queue: 'FAST_TRACK',
        denialReason: 'DUPLICATE',
        reportedAt: '2026-12-17T00:00:00.000Z',
      }),
    ]);
    const audit = deepFreeze([
      auditEntry('CLM-2026-0001', 'APPROVED', '2026-12-17T03:00:00.000Z'),
      auditEntry('CLM-2026-0002', 'DENIED', '2026-12-17T05:00:00.000Z'),
    ]);
    const claimsSnapshot = structuredClone(claims);
    const auditSnapshot = structuredClone(audit);

    const report = buildReport(claims, audit, NOW);
    const second = buildReport(claims, audit, NOW);

    expect(report).toEqual(second);
    expect(report.approvalRatePercent).toBe(50);
    expect(report.medianHoursToFirstDecision).toBe(4);
    expect(claims).toEqual(claimsSnapshot);
    expect(audit).toEqual(auditSnapshot);
  });
});
