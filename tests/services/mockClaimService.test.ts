import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { formatAuditEntryId } from '@/domain/audit';
import { claimService, createClaimService } from '@/services/claimService';
import { ServiceError } from '@/services/errors';
import { getStore, resetStore } from '@/services/serviceStore';

function first<T>(items: readonly T[]): T {
  const value = items[0];
  if (value === undefined) throw new Error('Expected at least one item.');
  return value;
}

function last<T>(items: readonly T[]): T {
  const value = items[items.length - 1];
  if (value === undefined) throw new Error('Expected at least one item.');
  return value;
}

async function expectRejectsWithCode(
  promise: Promise<unknown>,
  code: ServiceError['code'],
  message?: string,
): Promise<ServiceError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ServiceError);
    if (!(error instanceof ServiceError)) {
      throw new Error('Expected a ServiceError rejection.');
    }
    expect(error.code).toBe(code);
    if (message !== undefined) expect(error.message).toBe(message);
    return error;
  }
  throw new Error('Expected promise to reject with a ServiceError.');
}

describe('8 / 15 mockClaimService', () => {
  beforeEach(() => {
    resetStore();
    vi.stubEnv('MOCK_LATENCY_MIN_MS', '0');
    vi.stubEnv('MOCK_LATENCY_MAX_MS', '0');
    vi.stubEnv('MOCK_FAILURE_RATE', '0');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetStore();
  });

  it('listClaims returns all 120 ClaimListItems with description and denialReason matching the dataset', async () => {
    const service = createClaimService();
    const items = await service.listClaims();
    const dataset = getStore();

    expect(items).toHaveLength(120);
    expect(items.map((item) => item.id)).toEqual(dataset.claims.map((claim) => claim.id));

    const item = first(items);
    const sourceClaim = first(dataset.claims);
    expect(item.id).toBe('CLM-2026-0001');
    expect('description' in item).toBe(true);
    expect('denialReason' in item).toBe(true);
    expect(item.description).toBe(sourceClaim.description);
    expect(item.denialReason).toBe(sourceClaim.denialReason);
    expect(item.description.length).toBeGreaterThan(0);

    const deniedItem = items.find((candidate) => candidate.id === 'CLM-2026-0011');
    if (!deniedItem) throw new Error('Expected fixture CLM-2026-0011 in list');
    expect(deniedItem.status).toBe('DENIED');
    expect(deniedItem.denialReason).toBe('POLICY_LAPSED');
    expect(deniedItem.description.length).toBeGreaterThan(0);
  });

  it('getClaim returns ClaimDetail including policy and routing fields for a fixture', async () => {
    const service = createClaimService();
    const detail = await service.getClaim('CLM-2026-0002');

    expect(detail).toMatchObject({
      id: 'CLM-2026-0002',
      claimantName: 'Priya Raman',
      policyId: 'POL-100002',
      type: 'AUTO',
      status: 'IN_REVIEW',
      queue: 'SPECIALIST_INJURY',
      claimedAmount: 6400,
      reserveAmount: 6400,
      approvedAmount: null,
      denialReason: null,
      incidentDate: '2026-12-05',
      reportedAt: '2026-12-06T10:20:00.000Z',
      policyStartDate: '2025-01-20',
      city: 'Austin',
      state: 'TX',
      version: 4,
      injuryIndicated: true,
      isSimulatedFixture: true,
    });
    expect(detail.description.length).toBeGreaterThan(0);
    expect(detail.routingReasons).toEqual(['Injury reported; routed to injury specialist.']);
    expect(detail.flags).toEqual([
      {
        code: 'INJURY_INDICATED',
        severity: 'HIGH',
        label: 'Injury reported',
        detail: 'The claim states that someone was injured.',
      },
    ]);
    expect(detail.documents).toHaveLength(2);
    expect(first(detail.documents)).toMatchObject({
      id: 'DOC-0002-01',
      type: 'PHOTOS',
      label: 'Rear bumper and boot photos',
    });
  });

  it('getClaim throws ServiceError NOT_FOUND for an unknown claim', async () => {
    const service = createClaimService();

    await expectRejectsWithCode(
      service.getClaim('CLM-2026-9999'),
      'NOT_FOUND',
      'This claim could not be found.',
    );
  });

  it('getAudit returns a claim’s entries sorted by sequence and [] for an unknown claim', async () => {
    const service = createClaimService();
    const entries = await service.getAudit('CLM-2026-0002');

    expect(entries).toHaveLength(3);
    expect(entries.map((entry) => entry.sequence)).toEqual([1, 2, 3]);
    expect(entries.map((entry) => entry.action)).toEqual([
      'CLAIM_OPENED',
      'ROUTED',
      'REVIEW_STARTED',
    ]);
    expect(entries.every((entry) => entry.claimId === 'CLM-2026-0002')).toBe(true);

    const stored = getStore().audit.filter((entry) => entry.claimId === 'CLM-2026-0002');
    expect(entries).toEqual([...stored].sort((a, b) => a.sequence - b.sequence));

    expect(await service.getAudit('CLM-2026-9999')).toEqual([]);
  });

  it('listAudit returns all audit entries sorted by id', async () => {
    const service = createClaimService();
    const entries = await service.listAudit();
    const dataset = getStore();

    expect(entries).toHaveLength(dataset.audit.length);
    const ids = entries.map((entry) => entry.id);
    expect(ids).toEqual([...ids].sort());
    expect(ids).toEqual(dataset.audit.map((entry) => entry.id));
  });

  it('submitDecision success updates the store and appends an audit entry with the next sequence and AUD id', async () => {
    const service = createClaimService();
    const before = await service.getClaim('CLM-2026-0001');
    expect(before.status).toBe('OPEN');
    expect(before.version).toBe(3);

    const beforeAudit = await service.getAudit(before.id);
    expect(beforeAudit.map((entry) => entry.sequence)).toEqual([1, 2]);

    const initialAuditCount = getStore().audit.length;
    const expectedAuditId = formatAuditEntryId(initialAuditCount + 1);

    const result = await service.submitDecision({
      action: 'START_REVIEW',
      claimId: before.id,
      expectedVersion: before.version,
    });

    expect(result.claim.id).toBe(before.id);
    expect(result.claim.status).toBe('IN_REVIEW');
    expect(result.claim.version).toBe(before.version + 1);
    expect(result.claim.updatedAt).not.toBe(before.updatedAt);
    expect(Number.isFinite(Date.parse(result.claim.updatedAt))).toBe(true);
    expect(result.claim.queue).toBe(before.queue);
    expect(result.claim.reserveAmount).toBe(before.reserveAmount);
    expect(result.claim.approvedAmount).toBeNull();

    expect(result.entry).toHaveLength(1);
    const entry = first(result.entry);
    expect(entry).toMatchObject({
      id: expectedAuditId,
      claimId: before.id,
      sequence: 3,
      action: 'REVIEW_STARTED',
      actor: 'Reviewer (simulated)',
      fromStatus: 'OPEN',
      toStatus: 'IN_REVIEW',
      fromQueue: before.queue,
      toQueue: before.queue,
      note: null,
      denialReason: null,
      approvedAmount: null,
      at: result.claim.updatedAt,
    });

    const after = await service.getClaim(before.id);
    expect(after).toEqual(result.claim);
    expect(after.status).toBe('IN_REVIEW');
    expect(after.version).toBe(4);

    const afterAudit = await service.getAudit(before.id);
    expect(afterAudit).toHaveLength(3);
    expect(afterAudit.map((auditEntry) => auditEntry.sequence)).toEqual([1, 2, 3]);
    expect(last(afterAudit)).toEqual(entry);

    const allAudit = await service.listAudit();
    expect(allAudit).toHaveLength(initialAuditCount + 1);
    expect(last(allAudit).id).toBe(expectedAuditId);
  });

  it('submitDecision rejects a stale expectedVersion with VERSION_CONFLICT', async () => {
    const service = createClaimService();
    const claim = await service.getClaim('CLM-2026-0001');
    expect(claim.version).toBe(3);

    await expectRejectsWithCode(
      service.submitDecision({
        action: 'START_REVIEW',
        claimId: claim.id,
        expectedVersion: claim.version - 1,
      }),
      'VERSION_CONFLICT',
      'This claim was updated by someone else. Refresh to see the latest version.',
    );

    const after = await service.getClaim(claim.id);
    expect(after.status).toBe('OPEN');
    expect(after.version).toBe(claim.version);
  });

  it('submitDecision rejects an approval above the claimed amount with a safe VALIDATION_FAILED message', async () => {
    const service = createClaimService();
    const claim = await service.getClaim('CLM-2026-0007');
    expect(claim.status).toBe('IN_REVIEW');
    expect(claim.claimedAmount).toBe(4600);

    await expectRejectsWithCode(
      service.submitDecision({
        action: 'APPROVE',
        claimId: claim.id,
        expectedVersion: claim.version,
        approvedAmount: claim.claimedAmount + 1,
      }),
      'VALIDATION_FAILED',
      'Approved amount cannot be more than the claimed amount.',
    );

    const after = await service.getClaim(claim.id);
    expect(after.status).toBe('IN_REVIEW');
    expect(after.version).toBe(claim.version);
    expect(after.approvedAmount).toBeNull();
  });

  it('submitDecision rejects a disallowed action with INVALID_TRANSITION', async () => {
    const service = createClaimService();
    const claim = await service.getClaim('CLM-2026-0001');
    expect(claim.status).toBe('OPEN');

    await expectRejectsWithCode(
      service.submitDecision({
        action: 'APPROVE',
        claimId: claim.id,
        expectedVersion: claim.version,
        approvedAmount: 1000,
      }),
      'INVALID_TRANSITION',
      "This action is not available for the claim's current status.",
    );

    const after = await service.getClaim(claim.id);
    expect(after.status).toBe('OPEN');
    expect(after.version).toBe(claim.version);
  });

  it('submitDecision rejects an unknown claim with NOT_FOUND', async () => {
    const service = createClaimService();

    await expectRejectsWithCode(
      service.submitDecision({
        action: 'START_REVIEW',
        claimId: 'CLM-2026-9999',
        expectedVersion: 1,
      }),
      'NOT_FOUND',
      'This claim could not be found.',
    );
  });

  it('simulates an UNAVAILABLE outage for submitDecision outside test env, while listClaims never fails', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('MOCK_FAILURE_RATE', '1');
    const service = createClaimService();
    const claim = await service.getClaim('CLM-2026-0001');

    await expectRejectsWithCode(
      service.submitDecision({
        action: 'START_REVIEW',
        claimId: claim.id,
        expectedVersion: claim.version,
      }),
      'UNAVAILABLE',
      'Simulated service outage. Please retry.',
    );

    await expect(service.listClaims()).resolves.toHaveLength(120);

    const after = await service.getClaim('CLM-2026-0001');
    expect(after.status).toBe('OPEN');
    expect(after.version).toBe(claim.version);
  });

  it('skips the simulated outage when NODE_ENV is test even with a failure rate of 1', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('MOCK_FAILURE_RATE', '1');
    const service = createClaimService();
    const claim = await service.getClaim('CLM-2026-0001');

    const result = await service.submitDecision({
      action: 'START_REVIEW',
      claimId: claim.id,
      expectedVersion: claim.version,
    });

    expect(result.claim.status).toBe('IN_REVIEW');
    expect(result.claim.version).toBe(claim.version + 1);
  });

  it('returns deep copies so mutating returned details or list responses does not affect the store', async () => {
    const service = createClaimService();

    const detail = await service.getClaim('CLM-2026-0002');
    const detailSnapshot = structuredClone(detail);

    detail.claimantName = 'Tampered Name';
    detail.status = 'APPROVED';
    detail.reserveAmount = 1;
    detail.routingReasons.push('Tampered reason');
    const document = first(detail.documents);
    document.label = 'Tampered document';
    detail.documents.push({ ...document, id: 'DOC-TAMPER' });
    const flag = first(detail.flags);
    flag.label = 'Tampered flag';
    detail.flags.push({ ...flag, code: 'DOCUMENT_MISSING' });

    const refreshedDetail = await service.getClaim('CLM-2026-0002');
    expect(refreshedDetail).toEqual(detailSnapshot);

    const items = await service.listClaims();
    const firstItem = first(items);
    const originalFirst = structuredClone(firstItem);
    firstItem.claimantName = 'Tampered';
    firstItem.description = 'Tampered description';
    firstItem.flags.push({
      code: 'INJURY_INDICATED',
      severity: 'HIGH',
      label: 'Tampered',
      detail: 'Tampered',
    });
    items.push({ ...firstItem, id: 'CLM-2026-9999' });

    const refreshedItems = await service.listClaims();
    expect(refreshedItems).toHaveLength(120);
    expect(first(refreshedItems)).toEqual(originalFirst);
  });

  it('two createClaimService instances share the same in-memory store', async () => {
    const serviceA = createClaimService();
    const serviceB = createClaimService();
    const before = await serviceB.getClaim('CLM-2026-0001');
    expect(before.status).toBe('OPEN');
    expect(before.version).toBe(3);

    const result = await serviceA.submitDecision({
      action: 'START_REVIEW',
      claimId: before.id,
      expectedVersion: before.version,
    });
    expect(result.claim.status).toBe('IN_REVIEW');

    const fetchedThroughB = await serviceB.getClaim('CLM-2026-0001');
    expect(fetchedThroughB.status).toBe('IN_REVIEW');
    expect(fetchedThroughB.version).toBe(4);

    const auditThroughB = await serviceB.getAudit('CLM-2026-0001');
    expect(auditThroughB).toHaveLength(3);
    expect(last(auditThroughB).action).toBe('REVIEW_STARTED');
  });

  it('claimService singleton reads from the shared in-memory store', async () => {
    const detail = await claimService.getClaim('CLM-2026-0001');
    expect(detail.id).toBe('CLM-2026-0001');
    expect(detail.status).toBe('OPEN');
  });
});
