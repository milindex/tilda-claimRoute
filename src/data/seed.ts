import { faker } from '@faker-js/faker';

import { createAuditEntry } from '@/domain/audit';
import { AMOUNT_RANGE } from '@/domain/constants';
import { computeFlags } from '@/domain/flags';
import { routeClaim, type RoutingResult } from '@/domain/routing';
import type {
  AuditAction,
  AuditEntry,
  Claim,
  ClaimStatus,
  DenialReason,
  Flag,
  Policy,
  Queue,
} from '@/domain/types';
import { FIXTURE_CLAIMS, FIXTURE_POLICIES } from '@/data/fixtures';
import {
  FIRST_GENERATED_CLAIM_SEQUENCE,
  GENERATED_CLAIM_COUNT,
  GENERATED_POLICY_COUNT,
  TOTAL_CLAIM_COUNT,
  generatePoliciesAndClaims,
} from '@/data/generate';

const FAKER_SEED = 20260101;
const MINUTE_MS = 60_000;
const EXPECTED_AUTO_CLAIMS = 72;
const EXPECTED_PROPERTY_CLAIMS = 48;
const INFO_REQUESTED_NOTE = 'Requested supporting documents from the claimant.';
const DENIED_NOTE = 'Denial confirmed after reviewing the policy and the submitted evidence.';

export interface Dataset {
  policies: Policy[];
  claims: Claim[];
  audit: AuditEntry[];
}

interface HistoryStep {
  action: AuditAction;
  toStatus: ClaimStatus;
  note: string | null;
  denialReason: DenialReason | null;
  approvedAmount: number | null;
}

interface EntryInput {
  action: AuditAction;
  at: string;
  fromStatus: ClaimStatus | null;
  toStatus: ClaimStatus | null;
  fromQueue: Queue | null;
  toQueue: Queue | null;
  note: string | null;
  denialReason: DenialReason | null;
  approvedAmount: number | null;
}

function isOpenStatus(status: ClaimStatus): boolean {
  return status === 'OPEN' || status === 'IN_REVIEW' || status === 'INFO_REQUESTED';
}

function compareClaimIds(a: Claim, b: Claim): number {
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

function cloneClaim(claim: Claim): Claim {
  return {
    ...claim,
    documents: claim.documents.map((document) => ({ ...document })),
    flags: claim.flags.map((flag) => ({ ...flag })),
    routingReasons: [...claim.routingReasons],
  };
}

function flagsEqual(a: Flag[], b: Flag[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((flag, index) => {
    const other = b[index];
    return (
      other !== undefined &&
      flag.code === other.code &&
      flag.severity === other.severity &&
      flag.label === other.label &&
      flag.detail === other.detail
    );
  });
}

function stringListsEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** Enforces the reserve rules in AGENT.md Section 5.4. */
function assertReserveInvariant(claim: Claim): void {
  if (isOpenStatus(claim.status)) {
    if (
      claim.reserveAmount !== claim.claimedAmount ||
      claim.approvedAmount !== null ||
      claim.denialReason !== null
    ) {
      throw new Error(
        `Claim ${claim.id} violates the reserve invariant for status ${claim.status}.`,
      );
    }
    return;
  }

  if (claim.status === 'APPROVED') {
    if (
      claim.approvedAmount === null ||
      claim.reserveAmount !== claim.approvedAmount ||
      claim.denialReason !== null
    ) {
      throw new Error(`Claim ${claim.id} violates the reserve invariant for status APPROVED.`);
    }
    return;
  }

  if (claim.status === 'DENIED') {
    if (claim.reserveAmount !== 0 || claim.approvedAmount !== null || claim.denialReason === null) {
      throw new Error(`Claim ${claim.id} violates the reserve invariant for status DENIED.`);
    }
  }
}

function reviewStartedStep(): HistoryStep {
  return {
    action: 'REVIEW_STARTED',
    toStatus: 'IN_REVIEW',
    note: null,
    denialReason: null,
    approvedAmount: null,
  };
}

/** State-path steps after CLAIM_OPENED and ROUTED needed to reach the claim's status. */
function buildHistorySteps(claim: Claim): HistoryStep[] {
  switch (claim.status) {
    case 'OPEN':
      return [];
    case 'IN_REVIEW':
      return [reviewStartedStep()];
    case 'INFO_REQUESTED':
      return [
        reviewStartedStep(),
        {
          action: 'INFO_REQUESTED',
          toStatus: 'INFO_REQUESTED',
          note: INFO_REQUESTED_NOTE,
          denialReason: null,
          approvedAmount: null,
        },
      ];
    case 'APPROVED':
      return [
        reviewStartedStep(),
        {
          action: 'APPROVED',
          toStatus: 'APPROVED',
          note: null,
          denialReason: null,
          approvedAmount: claim.approvedAmount,
        },
      ];
    case 'DENIED':
      return [
        reviewStartedStep(),
        {
          action: 'DENIED',
          toStatus: 'DENIED',
          note: DENIED_NOTE,
          denialReason: claim.denialReason,
          approvedAmount: null,
        },
      ];
  }
}

/**
 * Sequential timestamps for the post-routing steps. The final step always lands exactly on
 * `endMs` (the claim's updatedAt) so the last audit entry matches the claim's last update.
 */
function buildStepTimes(count: number, startMs: number, endMs: number): number[] {
  if (count === 0) return [];
  const times: number[] = [];
  for (let step = 1; step <= count; step += 1) {
    if (step === count) {
      times.push(endMs);
    } else {
      times.push(startMs + Math.floor(((endMs - startMs) * step) / count));
    }
  }
  return times;
}

/**
 * Builds the full in-memory dataset: 12 hand-written fixture claims plus 108 generated claims
 * (AGENT.md Section 7.5). Deterministic: seeds Faker locally with a fixed seed and keeps all
 * counters local, so repeated calls return deep-equal results.
 */
export function buildDataset(): Dataset {
  // Seed Faker exactly once per dataset build; no other module calls faker.seed().
  faker.seed(FAKER_SEED);

  const generated = generatePoliciesAndClaims(FIXTURE_POLICIES.map((policy) => policy.id));

  if (generated.claims.length !== GENERATED_CLAIM_COUNT) {
    throw new Error(
      `Expected ${GENERATED_CLAIM_COUNT} generated claims, received ${generated.claims.length}.`,
    );
  }
  if (generated.policies.length !== GENERATED_POLICY_COUNT) {
    throw new Error(
      `Expected ${GENERATED_POLICY_COUNT} generated policies, received ${generated.policies.length}.`,
    );
  }

  generated.claims.forEach((claim, index) => {
    const expectedSequence = FIRST_GENERATED_CLAIM_SEQUENCE + index;
    const expectedId = `CLM-2026-${String(expectedSequence).padStart(4, '0')}`;
    if (claim.id !== expectedId) {
      throw new Error(`Generated claim ${index} has id ${claim.id}; expected ${expectedId}.`);
    }
  });

  const policies: Policy[] = [
    ...FIXTURE_POLICIES.map((policy) => ({ ...policy })),
    ...generated.policies.map((policy) => ({ ...policy })),
  ];
  const policyById = new Map<string, Policy>(policies.map((policy) => [policy.id, policy]));
  if (policyById.size !== policies.length) {
    throw new Error('Policy IDs must be unique.');
  }

  const totalClaimCount = FIXTURE_CLAIMS.length + generated.claims.length;
  if (totalClaimCount !== TOTAL_CLAIM_COUNT) {
    throw new Error(`Expected ${TOTAL_CLAIM_COUNT} total claims, received ${totalClaimCount}.`);
  }

  const allClaims: Claim[] = [
    ...FIXTURE_CLAIMS.map(cloneClaim),
    ...generated.claims.map((draft): Claim => ({
      ...draft,
      documents: draft.documents.map((document) => ({ ...document })),
      queue: 'STANDARD',
      flags: [],
      routingReasons: [],
      version: 1,
    })),
  ];

  const autoCount = allClaims.filter((claim) => claim.type === 'AUTO').length;
  const propertyCount = allClaims.filter((claim) => claim.type === 'PROPERTY').length;
  if (autoCount !== EXPECTED_AUTO_CLAIMS || propertyCount !== EXPECTED_PROPERTY_CLAIMS) {
    throw new Error(
      `Expected ${EXPECTED_AUTO_CLAIMS} AUTO and ${EXPECTED_PROPERTY_CLAIMS} PROPERTY claims; received ${autoCount} AUTO and ${propertyCount} PROPERTY.`,
    );
  }

  const fixtureById = new Map<string, Claim>(FIXTURE_CLAIMS.map((claim) => [claim.id, claim]));

  // Compute flags and routing for every claim from the full claim set.
  const routedClaims: Claim[] = allClaims.map((baseClaim) => {
    const policy = policyById.get(baseClaim.policyId);
    if (!policy) {
      throw new Error(`Claim ${baseClaim.id} references missing policy ${baseClaim.policyId}.`);
    }

    const otherOpenClaims = allClaims.filter(
      (other) =>
        other.id !== baseClaim.id &&
        other.policyId === baseClaim.policyId &&
        isOpenStatus(other.status),
    );

    const flags = computeFlags(baseClaim, {
      policyStartDate: policy.startDate,
      otherOpenClaims,
      medianAmountForType: AMOUNT_RANGE[baseClaim.type].median,
    });
    const routing: RoutingResult = routeClaim(baseClaim, flags);

    const authored = fixtureById.get(baseClaim.id);
    if (authored) {
      if (routing.queue !== authored.queue) {
        throw new Error(
          `Fixture ${baseClaim.id} routed to ${routing.queue}, but the authored queue is ${authored.queue}.`,
        );
      }
      if (!flagsEqual(flags, authored.flags)) {
        throw new Error(`Fixture ${baseClaim.id} computed flags do not match the authored flags.`);
      }
      if (!stringListsEqual(routing.reasons, authored.routingReasons)) {
        throw new Error(
          `Fixture ${baseClaim.id} routing reasons do not match the authored routing reasons.`,
        );
      }
    }

    return {
      ...baseClaim,
      queue: routing.queue,
      flags,
      routingReasons: routing.reasons,
    };
  });

  // DECISIONS.md S17: only the later-reported claim gets DUPLICATE_SUSPECT.
  const fixture0006 = routedClaims.find((claim) => claim.id === 'CLM-2026-0006');
  const fixture0007 = routedClaims.find((claim) => claim.id === 'CLM-2026-0007');
  if (!fixture0006 || !fixture0006.flags.some((flag) => flag.code === 'DUPLICATE_SUSPECT')) {
    throw new Error('Fixture CLM-2026-0006 must be flagged DUPLICATE_SUSPECT.');
  }
  if (!fixture0007 || fixture0007.flags.some((flag) => flag.code === 'DUPLICATE_SUSPECT')) {
    throw new Error('Fixture CLM-2026-0007 must not be flagged DUPLICATE_SUSPECT.');
  }

  const sortedRouted = [...routedClaims].sort(compareClaimIds);

  const finalClaims: Claim[] = [];
  const audit: AuditEntry[] = [];
  let nextEntryNumber = 1;

  for (const routed of sortedRouted) {
    assertReserveInvariant(routed);

    const reportedMs = Date.parse(routed.reportedAt);
    if (!Number.isFinite(reportedMs)) {
      throw new Error(`Claim ${routed.id} has an invalid reportedAt.`);
    }
    const routedMs = reportedMs + MINUTE_MS;
    const claimUpdatedMs = Date.parse(routed.updatedAt);
    if (!Number.isFinite(claimUpdatedMs)) {
      throw new Error(`Claim ${routed.id} has an invalid updatedAt.`);
    }

    const steps = buildHistorySteps(routed);
    let endMs: number;
    if (steps.length === 0) {
      // OPEN claims only have CLAIM_OPENED and ROUTED; the claim's last update is the routing.
      endMs = routedMs;
    } else {
      if (claimUpdatedMs < routedMs) {
        throw new Error(`Claim ${routed.id} was last updated before its routing entry.`);
      }
      endMs = claimUpdatedMs;
    }

    const stepTimes = buildStepTimes(steps.length, routedMs, endMs);

    const entries: AuditEntry[] = [];
    let sequence = 1;

    const append = (input: EntryInput): void => {
      entries.push(
        createAuditEntry({
          entryNumber: nextEntryNumber,
          claimId: routed.id,
          sequence,
          ...input,
        }),
      );
      nextEntryNumber += 1;
      sequence += 1;
    };

    append({
      action: 'CLAIM_OPENED',
      at: routed.reportedAt,
      fromStatus: null,
      toStatus: 'OPEN',
      fromQueue: null,
      toQueue: null,
      note: null,
      denialReason: null,
      approvedAmount: null,
    });

    append({
      action: 'ROUTED',
      at: new Date(routedMs).toISOString(),
      fromStatus: 'OPEN',
      toStatus: 'OPEN',
      fromQueue: null,
      toQueue: routed.queue,
      note: null,
      denialReason: null,
      approvedAmount: null,
    });

    let fromStatus: ClaimStatus = 'OPEN';
    steps.forEach((step, index) => {
      const timeMs = stepTimes[index] ?? endMs;
      append({
        action: step.action,
        at: new Date(timeMs).toISOString(),
        fromStatus,
        toStatus: step.toStatus,
        fromQueue: routed.queue,
        toQueue: routed.queue,
        note: step.note,
        denialReason: step.denialReason,
        approvedAmount: step.approvedAmount,
      });
      fromStatus = step.toStatus;
    });

    const lastEntry = entries[entries.length - 1];
    if (!lastEntry || lastEntry.toStatus !== routed.status) {
      throw new Error(`Audit history for ${routed.id} does not end in status ${routed.status}.`);
    }

    const nonNoteEntries = entries.filter((entry) => entry.action !== 'NOTE_ADDED').length;
    const finalClaim: Claim = {
      ...routed,
      version: 1 + nonNoteEntries,
      updatedAt: new Date(endMs).toISOString(),
    };

    assertReserveInvariant(finalClaim);

    finalClaims.push(finalClaim);
    audit.push(...entries);
  }

  return { policies, claims: finalClaims, audit };
}
