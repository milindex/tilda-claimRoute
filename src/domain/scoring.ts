import { AGE_POINTS_CAP, FLAG_POINTS } from './constants';
import type { Claim } from './types';

export { AGE_POINTS_CAP, FLAG_POINTS };

const DAY_MS = 24 * 60 * 60 * 1000;

export interface PriorityScore {
  /** flagPoints + agePoints */
  total: number;
  flagPoints: number;
  agePoints: number;
  /** Whole days from reportedAt to now, minimum 0. */
  ageDays: number;
}

/**
 * Priority score for queue ordering and the claim detail breakdown (AGENT.md Section 21.7).
 * Higher score means higher priority. A claim reported in the future relative to `now`
 * contributes zero age days.
 */
export function priorityScore(
  claim: Pick<Claim, 'flags' | 'reportedAt'>,
  now: Date,
): PriorityScore {
  const flagPoints = claim.flags.reduce((sum, flag) => sum + FLAG_POINTS[flag.severity], 0);

  const reportedMs = Date.parse(claim.reportedAt);
  const nowMs = now.getTime();
  const rawAgeDays =
    Number.isFinite(reportedMs) && Number.isFinite(nowMs)
      ? Math.floor((nowMs - reportedMs) / DAY_MS)
      : 0;
  const ageDays = Math.max(0, rawAgeDays);
  const agePoints = Math.min(ageDays, AGE_POINTS_CAP);

  return {
    total: flagPoints + agePoints,
    flagPoints,
    agePoints,
    ageDays,
  };
}
