import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyDecision } from '@/domain/decisions';
import type { AuditEntry, Decision } from '@/domain/types';
import { useDecisionMutation } from '@/features/claim-detail/useDecisionMutation';
import { claimService, type ClaimDetail, type ClaimListItem } from '@/services/claimService';
import { ServiceError } from '@/services/errors';
import { resetStore } from '@/services/serviceStore';
import { createQueryClient } from '@/lib/queryClient';
import { createQueryWrapper } from '../helpers/query';
import { enableFastMockServiceEnv } from '../helpers/serviceEnv';

type DecisionResult = Awaited<ReturnType<typeof claimService.submitDecision>>;

interface SeededCaches {
  claim: ClaimDetail;
  claims: ClaimListItem[];
  audit: AuditEntry[];
  client: QueryClient;
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function seedClaimCaches(claimId: string): Promise<SeededCaches> {
  const claim = await claimService.getClaim(claimId);
  const claims = await claimService.listClaims();
  const audit = await claimService.getAudit(claimId);
  const client = createQueryClient();
  client.setQueryData(['claim', claimId], claim);
  client.setQueryData(['claims'], claims);
  client.setQueryData(['audit', claimId], audit);
  return { claim, claims, audit, client };
}

let restoreEnv: () => void = () => undefined;

beforeEach(() => {
  restoreEnv = enableFastMockServiceEnv();
  resetStore();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  restoreEnv();
});

describe('useDecisionMutation optimistic updates (AGENT.md Section 21.4 / 21.15)', () => {
  it('updates detail, list, and audit caches after a successful decision', async () => {
    const { claim, claims, audit, client } = await seedClaimCaches('CLM-2026-0001');
    const wrapper = createQueryWrapper(client);
    const { result } = renderHook(() => useDecisionMutation(claim.id), { wrapper });

    let returned: DecisionResult | undefined;
    await act(async () => {
      returned = await result.current.mutateAsync({
        action: 'START_REVIEW',
        claimId: claim.id,
        expectedVersion: claim.version,
      });
    });

    expect(returned).toBeDefined();
    expect(returned?.claim.status).toBe('IN_REVIEW');
    expect(returned?.claim.version).toBe(claim.version + 1);
    expect(returned?.claim.reserveAmount).toBe(claim.reserveAmount);

    const cachedClaim = client.getQueryData<ClaimDetail>(['claim', claim.id]);
    expect(cachedClaim?.status).toBe('IN_REVIEW');
    expect(cachedClaim?.version).toBe(claim.version + 1);
    expect(cachedClaim?.reserveAmount).toBe(claim.reserveAmount);
    expect(cachedClaim?.approvedAmount).toBeNull();

    const cachedList = client.getQueryData<ClaimListItem[]>(['claims']);
    expect(cachedList).toHaveLength(claims.length);
    const listItem = cachedList?.find((item) => item.id === claim.id);
    expect(listItem?.status).toBe('IN_REVIEW');
    expect(listItem?.version).toBe(claim.version + 1);
    expect(listItem?.reserveAmount).toBe(claim.reserveAmount);

    const cachedAudit = client.getQueryData<AuditEntry[]>(['audit', claim.id]);
    expect(cachedAudit).toHaveLength(audit.length + 1);
    const added = cachedAudit?.find((entry) => entry.action === 'REVIEW_STARTED');
    expect(added).toBeDefined();
    expect(added?.pending).toBeUndefined();
    expect(added?.fromStatus).toBe('OPEN');
    expect(added?.toStatus).toBe('IN_REVIEW');
    expect(added?.sequence).toBe(audit.length + 1);
    expect(cachedAudit?.some((entry) => entry.pending === true)).toBe(false);
  });

  it('writes the predicted claim and a pending audit entry while pending, then swaps in the real entry', async () => {
    const { claim, audit, client } = await seedClaimCaches('CLM-2026-0001');
    const originalSubmit = claimService.submitDecision.bind(claimService);
    const gate = deferred<DecisionResult>();
    const submitSpy = vi
      .spyOn(claimService, 'submitDecision')
      .mockImplementation(() => gate.promise);
    const wrapper = createQueryWrapper(client);
    const { result } = renderHook(() => useDecisionMutation(claim.id), { wrapper });

    const decision: Decision = {
      action: 'START_REVIEW',
      claimId: claim.id,
      expectedVersion: claim.version,
    };

    let mutationPromise!: Promise<DecisionResult>;
    act(() => {
      mutationPromise = result.current.mutateAsync(decision);
    });
    mutationPromise.catch(() => undefined);

    await waitFor(() => {
      expect(client.getQueryData<ClaimDetail>(['claim', claim.id])?.status).toBe('IN_REVIEW');
    });

    expect(result.current.isPending).toBe(true);

    const predicted = client.getQueryData<ClaimDetail>(['claim', claim.id]);
    expect(predicted?.version).toBe(claim.version + 1);
    expect(predicted?.reserveAmount).toBe(claim.reserveAmount);
    expect(predicted?.approvedAmount).toBeNull();
    expect(predicted?.queue).toBe(claim.queue);

    const predictedList = client.getQueryData<ClaimListItem[]>(['claims']);
    const predictedItem = predictedList?.find((item) => item.id === claim.id);
    expect(predictedItem?.status).toBe('IN_REVIEW');
    expect(predictedItem?.version).toBe(claim.version + 1);
    expect(predictedItem?.reserveAmount).toBe(claim.reserveAmount);

    const optimisticAudit = client.getQueryData<AuditEntry[]>(['audit', claim.id]);
    expect(optimisticAudit).toHaveLength(audit.length + 1);
    const pendingEntry = optimisticAudit?.[optimisticAudit.length - 1];
    expect(pendingEntry?.pending).toBe(true);
    expect(pendingEntry?.action).toBe('REVIEW_STARTED');
    expect(pendingEntry?.fromStatus).toBe('OPEN');
    expect(pendingEntry?.toStatus).toBe('IN_REVIEW');
    expect(pendingEntry?.id.startsWith('PENDING-')).toBe(true);

    const realResult = await originalSubmit(decision);
    await act(async () => {
      gate.resolve(realResult);
      await mutationPromise;
    });

    expect(submitSpy).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
    });

    const finalClaim = client.getQueryData<ClaimDetail>(['claim', claim.id]);
    expect(finalClaim).toEqual(realResult.claim);

    const finalAudit = client.getQueryData<AuditEntry[]>(['audit', claim.id]);
    expect(finalAudit).toHaveLength(audit.length + 1);
    expect(finalAudit?.some((entry) => entry.pending === true)).toBe(false);
    expect(finalAudit?.some((entry) => entry.id.startsWith('PENDING-'))).toBe(false);
    const finalEntry = finalAudit?.[finalAudit.length - 1];
    expect(finalEntry?.id).toBe(realResult.entry[0]?.id);
    expect(finalEntry?.action).toBe('REVIEW_STARTED');
    expect(finalEntry?.sequence).toBe(audit.length + 1);
  });

  it('rolls all caches back exactly when the service rejects with VERSION_CONFLICT', async () => {
    const { claim, claims, audit, client } = await seedClaimCaches('CLM-2026-0001');
    const snapshotClaim = structuredClone(claim);
    const snapshotClaims = structuredClone(claims);
    const snapshotAudit = structuredClone(audit);
    const gate = deferred<DecisionResult>();
    const conflict = new ServiceError(
      'VERSION_CONFLICT',
      'This claim was updated by someone else. Refresh to see the latest version.',
    );
    vi.spyOn(claimService, 'submitDecision').mockImplementation(() => gate.promise);
    const wrapper = createQueryWrapper(client);
    const { result } = renderHook(() => useDecisionMutation(claim.id), { wrapper });

    let mutationPromise!: Promise<DecisionResult>;
    act(() => {
      mutationPromise = result.current.mutateAsync({
        action: 'START_REVIEW',
        claimId: claim.id,
        expectedVersion: claim.version,
      });
    });
    mutationPromise.catch(() => undefined);

    await waitFor(() => {
      expect(client.getQueryData<ClaimDetail>(['claim', claim.id])?.status).toBe('IN_REVIEW');
    });
    expect(
      client.getQueryData<AuditEntry[]>(['audit', claim.id])?.some((entry) => entry.pending),
    ).toBe(true);
    expect(client.getQueryData<ClaimDetail>(['claim', claim.id])?.version).toBe(claim.version + 1);
    expect(
      client.getQueryData<ClaimListItem[]>(['claims'])?.find((item) => item.id === claim.id)
        ?.status,
    ).toBe('IN_REVIEW');

    let caught: unknown;
    await act(async () => {
      gate.reject(conflict);
      caught = await mutationPromise.then(
        () => undefined,
        (reason: unknown) => reason,
      );
    });

    expect(caught).toBeInstanceOf(ServiceError);
    if (caught instanceof ServiceError) {
      expect(caught.code).toBe('VERSION_CONFLICT');
    }

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(result.current.error).toBeInstanceOf(ServiceError);
    if (result.current.error instanceof ServiceError) {
      expect(result.current.error.code).toBe('VERSION_CONFLICT');
    }

    expect(client.getQueryData<ClaimDetail>(['claim', claim.id])).toEqual(snapshotClaim);
    expect(client.getQueryData<ClaimListItem[]>(['claims'])).toEqual(snapshotClaims);
    expect(client.getQueryData<AuditEntry[]>(['audit', claim.id])).toEqual(snapshotAudit);
    expect(
      client
        .getQueryData<AuditEntry[]>(['audit', claim.id])
        ?.some((entry) => entry.pending === true),
    ).toBe(false);
  });

  it('leaves caches untouched when applyDecision rejects a validation error in onMutate', async () => {
    const { claim, claims, audit, client } = await seedClaimCaches('CLM-2026-0002');
    expect(claim.status).toBe('IN_REVIEW');
    const submitSpy = vi.spyOn(claimService, 'submitDecision');
    const wrapper = createQueryWrapper(client);
    const { result } = renderHook(() => useDecisionMutation(claim.id), { wrapper });

    let caught: unknown;
    await act(async () => {
      caught = await result.current
        .mutateAsync({
          action: 'APPROVE',
          claimId: claim.id,
          expectedVersion: claim.version,
          approvedAmount: claim.claimedAmount + 100,
        })
        .then(
          () => undefined,
          (reason: unknown) => reason,
        );
    });

    expect(caught).toBeInstanceOf(ServiceError);
    if (caught instanceof ServiceError) {
      expect(caught.code).toBe('VALIDATION_FAILED');
      expect(caught.message).toContain('Approved amount cannot be more than the claimed amount');
    }
    expect(submitSpy).not.toHaveBeenCalled();
    expect(client.getQueryData<ClaimDetail>(['claim', claim.id])).toEqual(claim);
    expect(client.getQueryData<ClaimListItem[]>(['claims'])).toEqual(claims);
    expect(client.getQueryData<AuditEntry[]>(['audit', claim.id])).toEqual(audit);

    // The pure domain function also agrees with the rejection.
    expect(() =>
      applyDecision(
        claim,
        {
          action: 'APPROVE',
          claimId: claim.id,
          expectedVersion: claim.version,
          approvedAmount: claim.claimedAmount + 100,
        },
        new Date().toISOString(),
      ),
    ).toThrow(ServiceError);
  });

  it('leaves caches untouched when expectedVersion is stale in onMutate', async () => {
    const { claim, claims, audit, client } = await seedClaimCaches('CLM-2026-0001');
    const submitSpy = vi.spyOn(claimService, 'submitDecision');
    const wrapper = createQueryWrapper(client);
    const { result } = renderHook(() => useDecisionMutation(claim.id), { wrapper });

    let caught: unknown;
    await act(async () => {
      caught = await result.current
        .mutateAsync({
          action: 'ADD_NOTE',
          claimId: claim.id,
          expectedVersion: claim.version + 1,
          note: 'A valid note with enough characters.',
        })
        .then(
          () => undefined,
          (reason: unknown) => reason,
        );
    });

    expect(caught).toBeInstanceOf(ServiceError);
    if (caught instanceof ServiceError) {
      expect(caught.code).toBe('VERSION_CONFLICT');
    }
    expect(submitSpy).not.toHaveBeenCalled();
    expect(client.getQueryData<ClaimDetail>(['claim', claim.id])).toEqual(claim);
    expect(client.getQueryData<ClaimListItem[]>(['claims'])).toEqual(claims);
    expect(client.getQueryData<AuditEntry[]>(['audit', claim.id])).toEqual(audit);
  });
});
