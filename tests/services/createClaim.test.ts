import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createClaimService,
  type ClaimService,
  type CreateClaimInput,
} from '@/services/claimService';
import { ServiceError } from '@/services/errors';
import { getStore, resetStore } from '@/services/serviceStore';

const service: ClaimService = createClaimService();

const baseInput: CreateClaimInput = {
  claimantName: 'Jordan Blake',
  policyId: 'POL-555555',
  type: 'PROPERTY',
  policyStartDate: '2025-01-01',
  incidentDate: '2026-12-01',
  claimedAmount: 2500,
  description: 'Water damage to the kitchen floor after a burst supply pipe.',
  injuryIndicated: false,
};

function restoreEnv(): void {
  delete process.env.MOCK_LATENCY_MIN_MS;
  delete process.env.MOCK_LATENCY_MAX_MS;
  delete process.env.MOCK_FAILURE_RATE;
}

async function expectValidationFailure(input: CreateClaimInput): Promise<ServiceError> {
  let caught: unknown;
  try {
    await service.createClaim(input);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ServiceError);
  const error = caught as ServiceError;
  expect(error.code).toBe('VALIDATION_FAILED');
  return error;
}

describe('createClaim service', () => {
  beforeEach(() => {
    process.env.MOCK_LATENCY_MIN_MS = '0';
    process.env.MOCK_LATENCY_MAX_MS = '0';
    process.env.MOCK_FAILURE_RATE = '0';
    resetStore();
    getStore();
  });

  afterEach(() => {
    restoreEnv();
    resetStore();
  });

  it('registers a new OPEN claim, creates the policy, and appends opened/routed audit entries', async () => {
    const before = getStore();
    const previousClaimCount = before.claims.length;
    const previousPolicyCount = before.policies.length;
    const previousAuditCount = before.audit.length;

    const claim = await service.createClaim(baseInput);

    expect(claim.id).toBe('CLM-2026-0121');
    expect(claim.claimantName).toBe('Jordan Blake');
    expect(claim.policyId).toBe('POL-555555');
    expect(claim.type).toBe('PROPERTY');
    expect(claim.status).toBe('OPEN');
    expect(claim.claimedAmount).toBe(2500);
    expect(claim.reserveAmount).toBe(2500);
    expect(claim.approvedAmount).toBeNull();
    expect(claim.denialReason).toBeNull();
    expect(claim.version).toBe(3);
    expect(claim.isSimulatedFixture).toBe(false);
    expect(claim.documents).toEqual([]);
    expect(claim.policyStartDate).toBe('2025-01-01');
    expect(claim.city).toBe('Unknown');
    expect(claim.state).toBe('NA');
    expect(claim.flags.map((flag) => flag.code)).toContain('DOCUMENT_MISSING');
    expect(claim.queue).toBe('STANDARD');

    const store = getStore();
    expect(store.claims).toHaveLength(previousClaimCount + 1);
    expect(store.policies).toHaveLength(previousPolicyCount + 1);
    expect(store.audit).toHaveLength(previousAuditCount + 2);

    const entries = await service.getAudit(claim.id);
    expect(entries.map((entry) => entry.action)).toEqual(['CLAIM_OPENED', 'ROUTED']);
    expect(entries.map((entry) => entry.sequence)).toEqual([1, 2]);
    expect(entries[0]?.id).toBe(`AUD-${String(previousAuditCount + 1).padStart(6, '0')}`);
    expect(entries[1]?.toQueue).toBe('STANDARD');

    const list = await service.listClaims();
    expect(list).toHaveLength(previousClaimCount + 1);
    expect(list.at(-1)?.id).toBe('CLM-2026-0121');
    expect(await service.getClaim(claim.id)).toEqual(claim);
  });

  it('reuses an existing policy and keeps sequential ids', async () => {
    const policyCount = getStore().policies.length;

    const first = await service.createClaim({
      ...baseInput,
      policyId: 'pol-100001',
      type: 'AUTO',
      incidentDate: '2026-12-12',
      claimedAmount: 900,
      description: 'Rear bumper scratched while parked outside the house.',
    });
    const second = await service.createClaim({
      ...baseInput,
      policyId: 'POL-100001',
      type: 'AUTO',
      incidentDate: '2026-12-13',
      claimedAmount: 800,
      description: 'Tail light cracked while reversing out of a driveway.',
    });

    expect(first.id).toBe('CLM-2026-0121');
    expect(second.id).toBe('CLM-2026-0122');
    expect(getStore().policies).toHaveLength(policyCount);
    expect(first.policyStartDate).toBe('2024-03-12');
    expect(first.city).toBe('Columbus');
    expect(first.state).toBe('OH');
    expect(first.queue).toBe('FAST_TRACK');
    expect(first.routingReasons).toEqual(['Low amount, no flags.']);
    expect(second.flags.map((flag) => flag.code)).toContain('DUPLICATE_SUSPECT');
    expect(second.queue).toBe('INVESTIGATE');
  });

  it('rejects invalid input with VALIDATION_FAILED', async () => {
    await expectValidationFailure({ ...baseInput, policyId: '12345' });
    await expectValidationFailure({ ...baseInput, description: 'Too short' });
    await expectValidationFailure({ ...baseInput, claimedAmount: 0 });
    await expectValidationFailure({ ...baseInput, claimedAmount: 10.5 });
    await expectValidationFailure({ ...baseInput, incidentDate: '2999-01-01' });
    await expectValidationFailure({
      ...baseInput,
      policyId: 'POL-555555',
      policyStartDate: '2026-12-02',
    });
    await expectValidationFailure({ ...baseInput, type: 'PROPERTY', policyId: 'POL-100001' });
    await expectValidationFailure({ ...baseInput, claimantName: 'A' });
    expect(getStore().claims).toHaveLength(120);
  });
});
