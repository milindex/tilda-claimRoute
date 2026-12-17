'use client';

import { useQuery } from '@tanstack/react-query';
import { claimService } from '@/services/claimService';

/** Loads the full claim list from the mock service for the queue workspace. */
export function useClaimsQuery() {
  return useQuery({
    queryKey: ['claims'],
    queryFn: () => claimService.listClaims(),
    staleTime: 30_000,
  });
}
