'use client';

import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { applyDecision, type AuditMeta } from '@/domain/decisions';
import type { AuditEntry, Decision } from '@/domain/types';
import { claimService, type ClaimDetail, type ClaimListItem } from '@/services/claimService';

type DecisionResult = Awaited<ReturnType<typeof claimService.submitDecision>>;

export interface DecisionMutationContext {
  previousClaim: ClaimDetail | undefined;
  previousClaims: ClaimListItem[] | undefined;
  previousAudit: AuditEntry[] | undefined;
  pendingId: string | null;
  applied: boolean;
}

function nextAuditEntryNumber(entries: readonly AuditEntry[]): number {
  let max = 0;
  for (const entry of entries) {
    const match = /^AUD-(\d+)$/.exec(entry.id);
    if (!match) continue;
    const digits = match[1];
    if (digits === undefined) continue;
    const value = Number(digits);
    if (Number.isFinite(value) && value > max) {
      max = value;
    }
  }
  return max + 1;
}

function previousClaimSequence(entries: readonly AuditEntry[], claimId: string): number {
  let max = 0;
  for (const entry of entries) {
    if (entry.claimId === claimId && entry.sequence > max) {
      max = entry.sequence;
    }
  }
  return max;
}

function applyClaimToList(claims: ClaimListItem[], claim: ClaimDetail): ClaimListItem[] {
  return claims.map((item) =>
    item.id === claim.id
      ? {
          ...item,
          status: claim.status,
          queue: claim.queue,
          reserveAmount: claim.reserveAmount,
          version: claim.version,
          updatedAt: claim.updatedAt,
          flags: claim.flags,
        }
      : item,
  );
}

function restoreCache<T>(
  queryClient: QueryClient,
  queryKey: readonly unknown[],
  previous: T | undefined,
): void {
  if (previous !== undefined) {
    queryClient.setQueryData<T>(queryKey, previous);
  } else {
    queryClient.removeQueries({ queryKey, exact: true });
  }
}

/**
 * Submits a decision with an optimistic update (AGENT.md Section 21.4).
 *
 * onMutate snapshots the detail, list, and audit caches, predicts the new claim
 * with the pure `applyDecision` domain function, and appends a pending audit entry.
 * If `applyDecision` rejects the decision, no cache is modified and the error
 * propagates to the mutation's error state. onError restores the snapshots exactly.
 * onSuccess swaps the pending entry for the authoritative result, and onSettled
 * invalidates the detail, list, and audit queries.
 */
export function useDecisionMutation(claimId: string) {
  const queryClient = useQueryClient();

  return useMutation<DecisionResult, Error, Decision, DecisionMutationContext>({
    mutationFn: (decision: Decision) => claimService.submitDecision(decision),

    onMutate: async (decision) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['claim', claimId], exact: true }),
        queryClient.cancelQueries({ queryKey: ['claims'], exact: true }),
        queryClient.cancelQueries({ queryKey: ['audit', claimId], exact: true }),
      ]);

      const previousClaim = queryClient.getQueryData<ClaimDetail>(['claim', claimId]);
      const previousClaims = queryClient.getQueryData<ClaimListItem[]>(['claims']);
      const previousAudit = queryClient.getQueryData<AuditEntry[]>(['audit', claimId]);

      if (!previousClaim) {
        return {
          previousClaim,
          previousClaims,
          previousAudit,
          pendingId: null,
          applied: false,
        };
      }

      const cachedAudit = previousAudit ?? [];
      const auditMeta: AuditMeta = {
        nextEntryNumber: nextAuditEntryNumber(cachedAudit),
        previousClaimSequence: previousClaimSequence(cachedAudit, decision.claimId),
      };
      const now = new Date().toISOString();

      // May throw ServiceError (VERSION_CONFLICT, INVALID_TRANSITION, VALIDATION_FAILED).
      // Throwing here leaves the caches untouched and puts the mutation into its error state.
      const predicted = applyDecision(previousClaim, decision, now, auditMeta);
      const predictedClaim: ClaimDetail = { ...previousClaim, ...predicted.claim };

      const pendingId = `PENDING-${decision.claimId}-${predictedClaim.version}`;
      const pendingEntries: AuditEntry[] = predicted.entries.map((entry, index) => ({
        ...entry,
        id: index === 0 ? pendingId : `${pendingId}-${index}`,
        pending: true,
      }));

      queryClient.setQueryData<ClaimDetail>(['claim', claimId], predictedClaim);
      if (previousClaims !== undefined) {
        queryClient.setQueryData<ClaimListItem[]>(
          ['claims'],
          applyClaimToList(previousClaims, predictedClaim),
        );
      }
      queryClient.setQueryData<AuditEntry[]>(
        ['audit', claimId],
        [...cachedAudit, ...pendingEntries],
      );

      return {
        previousClaim,
        previousClaims,
        previousAudit,
        pendingId,
        applied: true,
      };
    },

    onError: (_error, _decision, context) => {
      if (!context || !context.applied) {
        return;
      }

      restoreCache(queryClient, ['claim', claimId], context.previousClaim);
      restoreCache(queryClient, ['claims'], context.previousClaims);
      restoreCache(queryClient, ['audit', claimId], context.previousAudit);
    },

    onSuccess: (result, _decision, context) => {
      const updatedClaim = result.claim;

      queryClient.setQueryData<ClaimDetail>(['claim', claimId], updatedClaim);

      const currentClaims = queryClient.getQueryData<ClaimListItem[]>(['claims']);
      if (currentClaims !== undefined) {
        queryClient.setQueryData<ClaimListItem[]>(
          ['claims'],
          applyClaimToList(currentClaims, updatedClaim),
        );
      }

      const currentAudit = queryClient.getQueryData<AuditEntry[]>(['audit', claimId]);
      if (currentAudit !== undefined || context?.applied) {
        const withoutPending = (currentAudit ?? []).filter(
          (entry) => entry.pending !== true && entry.id !== context?.pendingId,
        );
        const merged = [...withoutPending];
        for (const entry of result.entry) {
          const alreadyPresent = merged.some(
            (existing) => existing.id === entry.id || existing.sequence === entry.sequence,
          );
          if (!alreadyPresent) {
            merged.push(entry);
          }
        }
        queryClient.setQueryData<AuditEntry[]>(['audit', claimId], merged);
      }

      toast.success('Decision recorded. Audit entry added.');
    },

    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['claim', claimId] }),
        queryClient.invalidateQueries({ queryKey: ['claims'] }),
        queryClient.invalidateQueries({ queryKey: ['audit', claimId] }),
      ]);
    },
  });
}
