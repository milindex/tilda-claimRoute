'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { Decision } from '@/domain/types';
import { claimService } from '@/services/claimService';

/**
 * Submits a decision and refreshes the claim, queue list, and audit trail.
 * Optimistic updates and rollback arrive in P2.
 */
export function useDecisionMutation(claimId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (decision: Decision) => claimService.submitDecision(decision),
    onSuccess: async () => {
      toast.success('Decision recorded. Audit entry added.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['claim', claimId] }),
        queryClient.invalidateQueries({ queryKey: ['claims'] }),
        queryClient.invalidateQueries({ queryKey: ['audit', claimId] }),
      ]);
    },
  });
}
