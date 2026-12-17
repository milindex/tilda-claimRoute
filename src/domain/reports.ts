import type { AuditAction, AuditEntry, Claim, ClaimStatus, DenialReason, Queue } from './types';
import { CLAIM_STATUSES, DENIAL_REASONS, QUEUES } from './types';

export interface DayDecisions {
  /** UTC date key, YYYY-MM-DD. */
  date: string;
  approved: number;
  denied: number;
  rerouted: number;
  infoRequested: number;
}

export interface Report {
  byQueue: Record<Queue, number>;
  byStatus: Record<ClaimStatus, number>;
  decisionsPerDay: DayDecisions[];
  denialReasons: Record<DenialReason, number>;
  approvalRatePercent: number | null;
  medianHoursToFirstDecision: number | null;
}

export type ReportClaim = Pick<Claim, 'id' | 'status' | 'queue' | 'denialReason' | 'reportedAt'>;

/** Number of UTC days covered by the decisions-per-day table, ending on `now`'s UTC date. */
export const REPORT_WINDOW_DAYS = 14;

type DecisionAuditAction = 'APPROVED' | 'DENIED' | 'REROUTED' | 'INFO_REQUESTED';
type DecisionCountKey = 'approved' | 'denied' | 'rerouted' | 'infoRequested';

const DECISION_FIELD: Record<DecisionAuditAction, DecisionCountKey> = {
  APPROVED: 'approved',
  DENIED: 'denied',
  REROUTED: 'rerouted',
  INFO_REQUESTED: 'infoRequested',
};

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

function isDecisionAuditAction(action: AuditAction): action is DecisionAuditAction {
  return action in DECISION_FIELD;
}

function zeroRecord<K extends string>(keys: readonly K[]): Record<K, number> {
  const record = {} as Record<K, number>;
  for (const key of keys) {
    record[key] = 0;
  }
  return record;
}

function parseTimestamp(value: string): number | null {
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

function utcDateKey(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

/**
 * Builds the reports aggregate (AGENT.md Section 21.9). Pure and deterministic:
 * the inputs are read only and the result depends solely on the arguments.
 */
export function buildReport(
  claims: readonly ReportClaim[],
  audit: readonly AuditEntry[],
  now: Date,
): Report {
  const byQueue = zeroRecord(QUEUES);
  const byStatus = zeroRecord(CLAIM_STATUSES);
  const denialReasons = zeroRecord(DENIAL_REASONS);

  const claimById = new Map<string, ReportClaim>();
  for (const claim of claims) {
    claimById.set(claim.id, claim);
    byQueue[claim.queue] += 1;
    byStatus[claim.status] += 1;
    if (claim.status === 'DENIED' && claim.denialReason !== null) {
      denialReasons[claim.denialReason] += 1;
    }
  }

  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const decisionsPerDay: DayDecisions[] = [];
  const dayIndexByDate = new Map<string, number>();
  for (let offset = REPORT_WINDOW_DAYS - 1; offset >= 0; offset -= 1) {
    const date = utcDateKey(todayUtc - offset * DAY_MS);
    dayIndexByDate.set(date, decisionsPerDay.length);
    decisionsPerDay.push({
      date,
      approved: 0,
      denied: 0,
      rerouted: 0,
      infoRequested: 0,
    });
  }

  const earliestDecisionByClaim = new Map<string, number>();
  for (const entry of audit) {
    if (!isDecisionAuditAction(entry.action)) continue;
    const time = parseTimestamp(entry.at);
    if (time === null) continue;

    const dayIndex = dayIndexByDate.get(utcDateKey(time));
    if (dayIndex !== undefined) {
      const day = decisionsPerDay[dayIndex];
      if (day !== undefined) {
        day[DECISION_FIELD[entry.action]] += 1;
      }
    }

    if (!claimById.has(entry.claimId)) continue;
    const earliest = earliestDecisionByClaim.get(entry.claimId);
    if (earliest === undefined || time < earliest) {
      earliestDecisionByClaim.set(entry.claimId, time);
    }
  }

  const approvedCount = byStatus.APPROVED;
  const deniedCount = byStatus.DENIED;
  const decidedCount = approvedCount + deniedCount;
  const approvalRatePercent =
    decidedCount === 0 ? null : Math.round((approvedCount / decidedCount) * 100 * 10) / 10;

  const hoursToFirstDecision: number[] = [];
  for (const [claimId, decisionTime] of earliestDecisionByClaim) {
    const claim = claimById.get(claimId);
    if (!claim) continue;
    const reportedTime = parseTimestamp(claim.reportedAt);
    if (reportedTime === null) continue;
    hoursToFirstDecision.push((decisionTime - reportedTime) / HOUR_MS);
  }
  hoursToFirstDecision.sort((a, b) => a - b);

  let medianHoursToFirstDecision: number | null = null;
  if (hoursToFirstDecision.length > 0) {
    const middle = Math.floor(hoursToFirstDecision.length / 2);
    if (hoursToFirstDecision.length % 2 === 1) {
      medianHoursToFirstDecision = hoursToFirstDecision[middle] ?? null;
    } else {
      const lower = hoursToFirstDecision[middle - 1];
      const upper = hoursToFirstDecision[middle];
      if (lower !== undefined && upper !== undefined) {
        medianHoursToFirstDecision = (lower + upper) / 2;
      }
    }
  }

  return {
    byQueue,
    byStatus,
    decisionsPerDay,
    denialReasons,
    approvalRatePercent,
    medianHoursToFirstDecision,
  };
}
