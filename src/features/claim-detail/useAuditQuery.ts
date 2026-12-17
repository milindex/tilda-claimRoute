'use client';

import { useQuery } from '@tanstack/react-query';
import { claimService } from '@/services/claimService';

/** Loads the append-only audit entries for a claim. */
export function useAuditQuery(claimId: string) {
  return useQuery({
    queryKey: ['audit', claimId],
    queryFn: () => claimService.getAudit(claimId),
    staleTime: 30_000,
  });
}
