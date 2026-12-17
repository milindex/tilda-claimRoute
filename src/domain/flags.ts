import { formatMoney } from '@/lib/format';

import {
  DOCUMENT_REQUIREMENT_MIN_AMOUNT,
  DUPLICATE_WINDOW_DAYS,
  EARLY_CLAIM_DAYS,
  FLAG_LABELS,
  OUTLIER_MULTIPLIER,
} from './constants';
import { FLAG_CODES, type Claim, type Flag, type FlagCode, type Severity } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface FlagContext {
  policyStartDate: string;
  /** Other claims on the same policy whose status is not APPROVED or DENIED. */
  otherOpenClaims: Claim[];
  /** Median claim amount for the claim's type, from AMOUNT_RANGE. */
  medianAmountForType: number;
}

const SEVERITY_RANK: Record<Severity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
const FLAG_CODE_RANK: Record<FlagCode, number> = FLAG_CODES.reduce(
  (ranks, code, index) => {
    ranks[code] = index;
    return ranks;
  },
  {} as Record<FlagCode, number>,
);

function utcDayNumber(dateIso: string): number {
  const dayPart = dateIso.slice(0, 10);
  const ms = Date.parse(`${dayPart}T00:00:00.000Z`);
  return Number.isFinite(ms) ? Math.floor(ms / DAY_MS) : 0;
}

/** Whole days between a policy start date (date only) and a reported datetime. */
function wholeDaysBetween(fromDate: string, toDateTime: string): number {
  const fromMs = Date.parse(`${fromDate.slice(0, 10)}T00:00:00.000Z`);
  const toMs = Date.parse(toDateTime);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return 0;
  return Math.max(0, Math.floor((toMs - fromMs) / DAY_MS));
}

/**
 * F1 duplicate rule (DECISIONS.md S17): only the later-reported claim in a same-policy,
 * close-incident pair is flagged, so the original claim is not treated as a duplicate of
 * the claim that was reported after it.
 */
function hasEarlierOpenClaimWithinWindow(claim: Claim, otherOpenClaims: Claim[]): boolean {
  const claimReportedMs = Date.parse(claim.reportedAt);
  if (!Number.isFinite(claimReportedMs)) return false;
  const claimIncidentDay = utcDayNumber(claim.incidentDate);

  return otherOpenClaims.some((other) => {
    if (other.id === claim.id) return false;

    const incidentDayDifference = Math.abs(utcDayNumber(other.incidentDate) - claimIncidentDay);
    if (incidentDayDifference > DUPLICATE_WINDOW_DAYS) return false;

    const otherReportedMs = Date.parse(other.reportedAt);
    if (!Number.isFinite(otherReportedMs)) return false;
    if (otherReportedMs < claimReportedMs) return true;
    if (otherReportedMs > claimReportedMs) return false;
    return other.id < claim.id;
  });
}

function makeFlag(code: FlagCode, severity: Severity, detail: string): Flag {
  return { code, severity, label: FLAG_LABELS[code], detail };
}

function sortFlags(flags: Flag[]): Flag[] {
  return [...flags].sort((a, b) => {
    const severityDifference = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (severityDifference !== 0) return severityDifference;
    return FLAG_CODE_RANK[a.code] - FLAG_CODE_RANK[b.code];
  });
}

/**
 * Computes the flags for a claim (AGENT.md Section 6.1, F1-F6).
 * Never mutates the claim. The wording avoids accusations: flags describe what needs review.
 */
export function computeFlags(claim: Claim, context: FlagContext): Flag[] {
  const flags: Flag[] = [];

  // F1: possible duplicate of an earlier-reported open claim on the same policy.
  if (hasEarlierOpenClaimWithinWindow(claim, context.otherOpenClaims)) {
    flags.push(
      makeFlag(
        'DUPLICATE_SUSPECT',
        'HIGH',
        `Another open claim on this policy has an incident date within ${DUPLICATE_WINDOW_DAYS} days.`,
      ),
    );
  }

  // F2: reported within 30 days of the policy start.
  const daysAfterPolicyStart = wholeDaysBetween(context.policyStartDate, claim.reportedAt);
  if (daysAfterPolicyStart < EARLY_CLAIM_DAYS) {
    flags.push(
      makeFlag(
        'EARLY_CLAIM',
        'MEDIUM',
        `Reported ${daysAfterPolicyStart} days after the policy started.`,
      ),
    );
  }

  // F3: claimed amount above the outlier multiple of the median for the claim type.
  if (claim.claimedAmount > OUTLIER_MULTIPLIER * context.medianAmountForType) {
    flags.push(
      makeFlag(
        'AMOUNT_OUTLIER',
        'MEDIUM',
        `Claimed ${formatMoney(claim.claimedAmount)} is more than ${OUTLIER_MULTIPLIER} times the typical ${claim.type.toLowerCase()} claim.`,
      ),
    );
  }

  // F4: no supporting document for a claim at or above the document threshold.
  if (claim.claimedAmount >= DOCUMENT_REQUIREMENT_MIN_AMOUNT && claim.documents.length === 0) {
    flags.push(
      makeFlag(
        'DOCUMENT_MISSING',
        'MEDIUM',
        'Claims of this size need at least one supporting document.',
      ),
    );
  }

  // F5: a document's extracted incident date differs from the claim's incident date.
  const hasDocumentMismatch = claim.documents.some(
    (document) =>
      document.extractedIncidentDate !== null &&
      document.extractedIncidentDate !== claim.incidentDate,
  );
  if (hasDocumentMismatch) {
    flags.push(
      makeFlag(
        'DOCUMENT_MISMATCH',
        'HIGH',
        'A supporting document shows a different incident date.',
      ),
    );
  }

  // F6: injury indicated on the claim.
  if (claim.injuryIndicated) {
    flags.push(makeFlag('INJURY_INDICATED', 'HIGH', 'The claim states that someone was injured.'));
  }

  return sortFlags(flags);
}
