import { formatMoney } from '@/lib/format';

import { FAST_TRACK_MAX_AMOUNT } from './constants';
import type { Claim, Flag, FlagCode, Queue } from './types';

export interface RoutingResult {
  queue: Queue;
  reasons: string[];
}

const DUPLICATE_REASON = 'Possible duplicate of an open claim on this policy.';
const EARLY_REASON = 'Claim reported within 30 days of the policy start.';
const INJURY_REASON = 'Injury reported; routed to injury specialist.';
const FAST_TRACK_REASON = 'Low amount, no flags.';

function outlierReason(claim: Claim): string {
  return `Claimed amount is more than 3 times the typical ${claim.type.toLowerCase()} claim.`;
}

function hasFlag(codes: Set<FlagCode>, code: FlagCode): boolean {
  return codes.has(code);
}

/**
 * Rule-based queue routing (AGENT.md Section 6.2). Rules are evaluated in order; the first
 * matching rule decides the queue and supplies its reasons. Pure and side-effect free.
 */
export function routeClaim(claim: Claim, flags: Flag[]): RoutingResult {
  const codes = new Set<FlagCode>(flags.map((flag) => flag.code));

  const hasDuplicate = hasFlag(codes, 'DUPLICATE_SUSPECT');
  const hasEarly = hasFlag(codes, 'EARLY_CLAIM');
  const hasOutlier = hasFlag(codes, 'AMOUNT_OUTLIER');

  // Rule 1: investigation review.
  if (hasDuplicate || (hasEarly && hasOutlier)) {
    const reasons: string[] = [];
    if (hasDuplicate) reasons.push(DUPLICATE_REASON);
    if (hasEarly && hasOutlier) {
      reasons.push(EARLY_REASON, outlierReason(claim));
    }
    return { queue: 'INVESTIGATE', reasons };
  }

  // Rule 2: injury specialist.
  if (hasFlag(codes, 'INJURY_INDICATED')) {
    return { queue: 'SPECIALIST_INJURY', reasons: [INJURY_REASON] };
  }

  // Rule 3: standard review.
  const aboveFastTrackLimit = claim.claimedAmount > FAST_TRACK_MAX_AMOUNT;
  if (aboveFastTrackLimit || flags.length > 0) {
    const reasons: string[] = [];
    if (aboveFastTrackLimit) {
      reasons.push(`Amount above fast-track limit of ${formatMoney(FAST_TRACK_MAX_AMOUNT)}.`);
    }
    for (const flag of flags) {
      reasons.push(`Flagged for standard review: ${flag.label}.`);
    }
    return { queue: 'STANDARD', reasons };
  }

  // Rule 4: fast track.
  return { queue: 'FAST_TRACK', reasons: [FAST_TRACK_REASON] };
}
