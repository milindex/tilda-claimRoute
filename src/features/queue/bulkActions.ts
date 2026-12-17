import { QUEUE_LABELS, STATUS_LABELS } from '@/domain/constants';
import { allowedActions } from '@/domain/lifecycle';
import type { Queue } from '@/domain/types';
import { getServiceErrorMessage } from '@/lib/format';
import { claimService, type ClaimListItem, type ClaimService } from '@/services/claimService';

export interface BulkActionSkip {
  claimId: string;
  reason: string;
}

export interface BulkActionResult {
  applied: number;
  /** Ids of claims whose decision was saved, in the order they were processed. */
  appliedIds: string[];
  skipped: BulkActionSkip[];
}

export type BulkDecisionService = Pick<ClaimService, 'submitDecision'>;

/**
 * Applies a decision-producing callback to each selected claim in the order of the full claims
 * list. Callbacks return a skip reason when the claim cannot be processed, or null on success;
 * service errors are caught per claim and recorded as skipped so one failure does not abort the
 * rest of the batch.
 */
async function applyToSelected(
  claims: readonly ClaimListItem[],
  selectedIds: ReadonlySet<string>,
  apply: (claim: ClaimListItem) => Promise<string | null>,
): Promise<BulkActionResult> {
  const result: BulkActionResult = { applied: 0, appliedIds: [], skipped: [] };

  for (const claim of claims) {
    if (!selectedIds.has(claim.id)) continue;

    try {
      const skipReason = await apply(claim);
      if (skipReason !== null) {
        result.skipped.push({ claimId: claim.id, reason: skipReason });
        continue;
      }
      result.applied += 1;
      result.appliedIds.push(claim.id);
    } catch (error) {
      result.skipped.push({ claimId: claim.id, reason: getServiceErrorMessage(error) });
    }
  }

  return result;
}

/**
 * Bulk reroute (AGENT.md Section 21.16): only IN_REVIEW claims may be rerouted, and a claim
 * already in the target queue is skipped.
 */
export async function applyBulkReroute(
  claims: readonly ClaimListItem[],
  selectedIds: ReadonlySet<string>,
  newQueue: Queue,
  note: string,
  service: BulkDecisionService = claimService,
): Promise<BulkActionResult> {
  return applyToSelected(claims, selectedIds, async (claim) => {
    if (!allowedActions(claim.status).includes('REROUTE')) {
      return `action not available for status ${STATUS_LABELS[claim.status]}`;
    }
    if (claim.queue === newQueue) {
      return `already in ${QUEUE_LABELS[newQueue]}`;
    }

    await service.submitDecision({
      action: 'REROUTE',
      claimId: claim.id,
      expectedVersion: claim.version,
      newQueue,
      note,
    });
    return null;
  });
}

/**
 * Bulk add note (AGENT.md Section 21.16): ADD_NOTE is allowed for every non-terminal status;
 * terminal claims are skipped.
 */
export async function applyBulkNote(
  claims: readonly ClaimListItem[],
  selectedIds: ReadonlySet<string>,
  note: string,
  service: BulkDecisionService = claimService,
): Promise<BulkActionResult> {
  return applyToSelected(claims, selectedIds, async (claim) => {
    if (!allowedActions(claim.status).includes('ADD_NOTE')) {
      return 'claim is closed';
    }

    await service.submitDecision({
      action: 'ADD_NOTE',
      claimId: claim.id,
      expectedVersion: claim.version,
      note,
    });
    return null;
  });
}

/**
 * Formats the bulk result message exactly as AGENT.md Section 21.16 requires:
 * "Applied to {n} claims. {m} skipped: {reasons}." (or "... 0 skipped.").
 */
export function formatBulkResultMessage(result: BulkActionResult): string {
  const skippedCount = result.skipped.length;
  if (skippedCount === 0) {
    return `Applied to ${result.applied} claims. 0 skipped.`;
  }
  const reasons = result.skipped
    .map((skip) => `${skip.claimId} (${skip.reason.replace(/\.+$/, '')})`)
    .join('; ');
  return `Applied to ${result.applied} claims. ${skippedCount} skipped: ${reasons}.`;
}
