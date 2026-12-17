'use client';

import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { claimService, type ClaimDetail } from '@/services/claimService';
import { ServiceError } from '@/services/errors';

/**
 * Loads a single claim. The server-rendered claim is used as initialData so the
 * page renders immediately; a simulated outage (dev only) fails the first
 * client fetch so the Retry flow can be demonstrated.
 */
export function useClaimQuery(
  claimId: string,
  initialClaim: ClaimDetail | null,
  simulateError: boolean,
) {
  const simulatedFailureRef = useRef(false);

  return useQuery({
    queryKey: ['claim', claimId],
    queryFn: () => {
      if (simulateError && !simulatedFailureRef.current) {
        simulatedFailureRef.current = true;
        throw new ServiceError('UNAVAILABLE', 'Simulated service outage. Please retry.');
      }
      return claimService.getClaim(claimId);
    },
    initialData: initialClaim ?? undefined,
    staleTime: 30_000,
  });
}
