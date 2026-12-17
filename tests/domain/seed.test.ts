import { describe, expect, it } from 'vitest';

import { FIXTURE_CLAIMS, FIXTURE_POLICIES } from '@/data/fixtures';
import { DATASET_NOW } from '@/data/generate';
import { buildDataset } from '@/data/seed';
import { formatAuditEntryId } from '@/domain/audit';
import { AMOUNT_RANGE } from '@/domain/constants';
import { computeFlags } from '@/domain/flags';
import { routeClaim } from '@/domain/routing';
import { CLAIM_STATUSES, type Claim, type ClaimStatus } from '@/domain/types';

const dataset = buildDataset();

const OPEN_STATUSES: readonly ClaimStatus[] = ['OPEN', 'IN_REVIEW', 'INFO_REQUESTED'];

function isNonTerminal(status: ClaimStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

function expectedClaimIds(): string[] {
  return Array.from(
    { length: 120 },
    (_, index) => `CLM-2026-${String(index + 1).padStart(4, '0')}`,
  );
}

function findClaim(id: string): Claim {
  const claim = dataset.claims.find((item) => item.id === id);
  if (!claim) throw new Error(`Missing claim ${id}`);
  return claim;
}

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

describe('7.5 / 15 buildDataset — counts, uniqueness and determinism', () => {
  it('builds 120 claims (12 fixtures + 108 generated), 101 policies and the 72/48 type split', () => {
    expect(dataset.claims).toHaveLength(120);

    const fixtureClaims = dataset.claims.filter((claim) => claim.isSimulatedFixture);
    const generatedClaims = dataset.claims.filter((claim) => !claim.isSimulatedFixture);
    expect(fixtureClaims).toHaveLength(12);
    expect(generatedClaims).toHaveLength(108);

    const expected = expectedClaimIds();
    expect(fixtureClaims.map((claim) => claim.id)).toEqual(expected.slice(0, 12));
    expect(generatedClaims.map((claim) => claim.id)).toEqual(expected.slice(12));

    expect(dataset.policies).toHaveLength(101);
    expect(FIXTURE_POLICIES).toHaveLength(11);
    expect(dataset.policies.length - FIXTURE_POLICIES.length).toBe(90);

    const policyIds = new Set(dataset.policies.map((policy) => policy.id));
    for (const fixturePolicy of FIXTURE_POLICIES) {
      expect(policyIds.has(fixturePolicy.id)).toBe(true);
    }

    expect(dataset.claims.filter((claim) => claim.type === 'AUTO')).toHaveLength(72);
    expect(dataset.claims.filter((claim) => claim.type === 'PROPERTY')).toHaveLength(48);

    for (const status of CLAIM_STATUSES) {
      expect(
        dataset.claims.some((claim) => claim.isSimulatedFixture && claim.status === status),
      ).toBe(true);
    }
  });

  it('has unique claim, policy and audit ids', () => {
    const claimIds = dataset.claims.map((claim) => claim.id);
    const policyIds = dataset.policies.map((policy) => policy.id);
    const auditIds = dataset.audit.map((entry) => entry.id);

    expect(new Set(claimIds).size).toBe(claimIds.length);
    expect(new Set(policyIds).size).toBe(policyIds.length);
    expect(new Set(auditIds).size).toBe(auditIds.length);
    expect(claimIds).toHaveLength(120);
    expect(policyIds).toHaveLength(101);
  });

  it('is deterministic across repeated buildDataset() calls', () => {
    const second = buildDataset();

    expect(second).toEqual(dataset);
    expect(second).not.toBe(dataset);
    expect(second.claims).not.toBe(dataset.claims);
    expect(second.policies).not.toBe(dataset.policies);
    expect(second.audit).not.toBe(dataset.audit);
  });
});

describe('7.5 fixture routing and stored flags', () => {
  it('recomputes every fixture claim’s flags and routing to match its authored queue, flags and reasons', () => {
    const authoredById = new Map(FIXTURE_CLAIMS.map((claim) => [claim.id, claim]));
    const policyById = new Map(dataset.policies.map((policy) => [policy.id, policy]));
    const fixtureClaims = dataset.claims.filter((claim) => claim.isSimulatedFixture);

    expect(fixtureClaims).toHaveLength(12);

    for (const claim of fixtureClaims) {
      const authored = authoredById.get(claim.id);
      if (!authored) throw new Error(`Missing authored fixture ${claim.id}`);
      const policy = policyById.get(claim.policyId);
      if (!policy) throw new Error(`Missing policy ${claim.policyId}`);

      const otherOpenClaims = dataset.claims.filter(
        (other) =>
          other.id !== claim.id && other.policyId === claim.policyId && isNonTerminal(other.status),
      );
      const flags = computeFlags(claim, {
        policyStartDate: policy.startDate,
        otherOpenClaims,
        medianAmountForType: AMOUNT_RANGE[claim.type].median,
      });
      const routing = routeClaim(claim, flags);

      expect(claim.flags, claim.id).toEqual(authored.flags);
      expect(flags, claim.id).toEqual(authored.flags);
      expect(claim.queue, claim.id).toBe(authored.queue);
      expect(routing.queue, claim.id).toBe(authored.queue);
      expect(claim.routingReasons, claim.id).toEqual(authored.routingReasons);
      expect(routing.reasons, claim.id).toEqual(authored.routingReasons);
    }
  });

  it('flags fixture 0006 as INVESTIGATE/DUPLICATE_SUSPECT and keeps fixture 0007 STANDARD with no flags', () => {
    const fixture0006 = findClaim('CLM-2026-0006');
    const fixture0007 = findClaim('CLM-2026-0007');

    expect(fixture0006.queue).toBe('INVESTIGATE');
    expect(fixture0006.flags.map((flag) => flag.code)).toContain('DUPLICATE_SUSPECT');
    expect(fixture0006.routingReasons).toEqual([
      'Possible duplicate of an open claim on this policy.',
    ]);

    expect(fixture0007.queue).toBe('STANDARD');
    expect(fixture0007.flags).toEqual([]);
    expect(fixture0007.routingReasons).toEqual(['Amount above fast-track limit of $1,500.']);
  });

  it('stores flags and routing consistent with recomputation for all 120 claims', () => {
    const policyById = new Map(dataset.policies.map((policy) => [policy.id, policy]));

    for (const claim of dataset.claims) {
      const policy = policyById.get(claim.policyId);
      if (!policy) throw new Error(`Missing policy ${claim.policyId}`);
      const otherOpenClaims = dataset.claims.filter(
        (other) =>
          other.id !== claim.id && other.policyId === claim.policyId && isNonTerminal(other.status),
      );
      const flags = computeFlags(claim, {
        policyStartDate: policy.startDate,
        otherOpenClaims,
        medianAmountForType: AMOUNT_RANGE[claim.type].median,
      });

      expect(claim.flags, claim.id).toEqual(flags);
      expect(routeClaim(claim, claim.flags), claim.id).toEqual({
        queue: claim.queue,
        reasons: claim.routingReasons,
      });
    }
  });
});

describe('5.4 / 7.5 reserve invariant over the seeded dataset', () => {
  it('satisfies the reserve rules for every claim', () => {
    for (const claim of dataset.claims) {
      if (isNonTerminal(claim.status)) {
        expect(claim.reserveAmount, claim.id).toBe(claim.claimedAmount);
        expect(claim.approvedAmount, claim.id).toBeNull();
        expect(claim.denialReason, claim.id).toBeNull();
      } else if (claim.status === 'APPROVED') {
        expect(claim.approvedAmount, claim.id).not.toBeNull();
        expect(claim.reserveAmount, claim.id).toBe(claim.approvedAmount);
        expect(claim.denialReason, claim.id).toBeNull();
      } else {
        expect(claim.denialReason, claim.id).not.toBeNull();
        expect(claim.reserveAmount, claim.id).toBe(0);
        expect(claim.approvedAmount, claim.id).toBeNull();
      }
    }
  });
});

describe('7.5 audit history and IDs over the seeded dataset', () => {
  it('builds contiguous per-claim audit histories, sequential global AUD ids and consistent versions', () => {
    const entriesByClaim = new Map<string, typeof dataset.audit>();
    for (const entry of dataset.audit) {
      const list = entriesByClaim.get(entry.claimId) ?? [];
      list.push(entry);
      entriesByClaim.set(entry.claimId, list);
    }

    expect(dataset.audit.map((entry) => entry.id)).toEqual(
      dataset.audit.map((_, index) => formatAuditEntryId(index + 1)),
    );
    expect(new Set(dataset.audit.map((entry) => entry.id)).size).toBe(dataset.audit.length);

    for (const claim of dataset.claims) {
      const entries = entriesByClaim.get(claim.id) ?? [];
      expect(entries.length, claim.id).toBeGreaterThanOrEqual(1);
      expect(entries.length, claim.id).toBeLessThanOrEqual(6);
      expect(
        entries.map((entry) => entry.sequence),
        claim.id,
      ).toEqual(Array.from({ length: entries.length }, (_, index) => index + 1));

      for (const entry of entries) {
        expect(entry.claimId, claim.id).toBe(claim.id);
        expect(entry.actor, claim.id).toBe('Reviewer (simulated)');
      }

      const lastEntry = last(entries);
      expect(lastEntry.toStatus, claim.id).toBe(claim.status);
      expect(lastEntry.at, claim.id).toBe(claim.updatedAt);
      expect(first(entries).action, claim.id).toBe('CLAIM_OPENED');

      const nonNoteEntryCount = entries.filter((entry) => entry.action !== 'NOTE_ADDED').length;
      expect(claim.version, claim.id).toBe(1 + nonNoteEntryCount);
    }

    const claimIds = new Set(dataset.claims.map((claim) => claim.id));
    for (const entry of dataset.audit) {
      expect(claimIds.has(entry.claimId)).toBe(true);
    }
  });

  it('returns claim and audit ids in sorted order', () => {
    const claimIds = dataset.claims.map((claim) => claim.id);
    const auditIds = dataset.audit.map((entry) => entry.id);

    expect(claimIds).toEqual(expectedClaimIds());
    expect(claimIds).toEqual([...claimIds].sort());
    expect(auditIds).toEqual([...auditIds].sort());
  });
});

describe('7.1 / 7.5 generated claims — valid ISO dates and values', () => {
  it('gives every generated claim valid ISO dates with reportedAt >= incidentDate and updatedAt >= reportedAt', () => {
    const generatedClaims = dataset.claims.filter((claim) => !claim.isSimulatedFixture);
    expect(generatedClaims).toHaveLength(108);

    for (const claim of generatedClaims) {
      expect(claim.id, claim.id).toMatch(/^CLM-2026-\d{4}$/);
      expect(claim.incidentDate, claim.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);

      const incidentMs = Date.parse(`${claim.incidentDate}T00:00:00.000Z`);
      const reportedMs = Date.parse(claim.reportedAt);
      const updatedMs = Date.parse(claim.updatedAt);

      expect(Number.isFinite(incidentMs), claim.id).toBe(true);
      expect(Number.isFinite(reportedMs), claim.id).toBe(true);
      expect(Number.isFinite(updatedMs), claim.id).toBe(true);

      expect(new Date(incidentMs).toISOString().slice(0, 10), claim.id).toBe(claim.incidentDate);
      expect(new Date(reportedMs).toISOString(), claim.id).toBe(claim.reportedAt);
      expect(new Date(updatedMs).toISOString(), claim.id).toBe(claim.updatedAt);

      expect(reportedMs, claim.id).toBeGreaterThanOrEqual(incidentMs);
      expect(updatedMs, claim.id).toBeGreaterThanOrEqual(reportedMs);
      expect(reportedMs, claim.id).toBeLessThanOrEqual(DATASET_NOW.getTime());

      const range = AMOUNT_RANGE[claim.type];
      expect(Number.isInteger(claim.claimedAmount), claim.id).toBe(true);
      expect(claim.claimedAmount, claim.id).toBeGreaterThanOrEqual(range.min);
      expect(claim.claimedAmount, claim.id).toBeLessThanOrEqual(range.max);
      expect(claim.documents.length, claim.id).toBeLessThanOrEqual(3);
      expect(claim.description.length, claim.id).toBeGreaterThan(0);
    }
  });
});
