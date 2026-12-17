import { applyDecision } from '@/domain/decisions';
import type { AuditEntry, Claim, Decision, Policy } from '@/domain/types';

import type { ClaimDetail, ClaimListItem, ClaimService } from './claimService';
import { ServiceError } from './errors';
import { getStore } from './serviceStore';

const DEFAULT_LATENCY_MIN_MS = 300;
const DEFAULT_LATENCY_MAX_MS = 900;
const DEFAULT_FAILURE_RATE = 0.05;
const NOT_FOUND_MESSAGE = 'This claim could not be found.';
const UNAVAILABLE_MESSAGE = 'Simulated service outage. Please retry.';

function envString(raw: string | undefined): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseFiniteNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function hasProcessEnv(): boolean {
  return typeof process !== 'undefined' && process.env !== undefined;
}

function readLatencyRange(): { min: number; max: number } {
  let minRaw: string | undefined;
  let maxRaw: string | undefined;
  if (hasProcessEnv()) {
    minRaw = envString(process.env.MOCK_LATENCY_MIN_MS);
    maxRaw = envString(process.env.MOCK_LATENCY_MAX_MS);
  }
  const first = parseFiniteNumber(minRaw) ?? DEFAULT_LATENCY_MIN_MS;
  const second = parseFiniteNumber(maxRaw) ?? DEFAULT_LATENCY_MAX_MS;
  const low = Math.max(0, Math.min(first, second));
  const high = Math.max(0, Math.max(first, second));
  return { min: low, max: high };
}

/** Resolves after a random delay between MOCK_LATENCY_MIN_MS and MOCK_LATENCY_MAX_MS. */
function waitLatency(): Promise<void> {
  const { min, max } = readLatencyRange();
  const delay = Math.round(min + Math.random() * (max - min));
  return new Promise((resolve) => {
    setTimeout(resolve, delay);
  });
}

function readFailureRate(): number {
  let raw: string | undefined;
  if (hasProcessEnv()) {
    raw = envString(process.env.MOCK_FAILURE_RATE);
    if (raw === undefined) {
      raw = envString(process.env.NEXT_PUBLIC_MOCK_FAILURE_RATE);
    }
  }
  const parsed = parseFiniteNumber(raw) ?? DEFAULT_FAILURE_RATE;
  return Math.min(1, Math.max(0, parsed));
}

function isTestEnvironment(): boolean {
  return hasProcessEnv() && process.env.NODE_ENV === 'test';
}

/** Random outage simulation; applies to submitDecision only, never to list calls. */
function shouldSimulateOutage(): boolean {
  if (isTestEnvironment()) return false;
  const rate = readFailureRate();
  if (rate <= 0) return false;
  return Math.random() < rate;
}

function toClaimListItem(claim: Claim): ClaimListItem {
  return {
    id: claim.id,
    claimantName: claim.claimantName,
    policyId: claim.policyId,
    type: claim.type,
    status: claim.status,
    denialReason: claim.denialReason,
    queue: claim.queue,
    claimedAmount: claim.claimedAmount,
    reserveAmount: claim.reserveAmount,
    reportedAt: claim.reportedAt,
    updatedAt: claim.updatedAt,
    description: claim.description,
    flags: claim.flags.map((flag) => ({ ...flag })),
    version: claim.version,
    injuryIndicated: claim.injuryIndicated,
    isSimulatedFixture: claim.isSimulatedFixture,
  };
}

function toClaimDetail(claim: Claim, policy: Policy): ClaimDetail {
  return {
    ...toClaimListItem(claim),
    incidentDate: claim.incidentDate,
    documents: claim.documents.map((document) => ({ ...document })),
    approvedAmount: claim.approvedAmount,
    denialReason: claim.denialReason,
    routingReasons: [...claim.routingReasons],
    policyStartDate: policy.startDate,
    city: policy.city,
    state: policy.state,
  };
}

function nextAuditEntryNumber(audit: readonly AuditEntry[]): number {
  let max = 0;
  for (const entry of audit) {
    const match = /^AUD-(\d+)$/.exec(entry.id);
    if (!match) continue;
    const digits = match[1];
    if (digits === undefined) continue;
    const value = Number(digits);
    if (Number.isFinite(value) && value > max) max = value;
  }
  return max + 1;
}

function previousClaimSequence(audit: readonly AuditEntry[], claimId: string): number {
  let max = 0;
  for (const entry of audit) {
    if (entry.claimId === claimId && entry.sequence > max) max = entry.sequence;
  }
  return max;
}

/**
 * In-memory ClaimService with simulated latency and outage probability (AGENT.md Section 8.2).
 * All instances share the module-level store from serviceStore.ts. Every method returns deep
 * copies so callers cannot mutate stored data.
 */
export function createClaimService(): ClaimService {
  return {
    async listClaims(): Promise<ClaimListItem[]> {
      await waitLatency();
      const store = getStore();
      return structuredClone(store.claims.map(toClaimListItem));
    },

    async getClaim(id: string): Promise<ClaimDetail> {
      await waitLatency();
      const store = getStore();
      const claim = store.claims.find((item) => item.id === id);
      if (!claim) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_MESSAGE);
      }
      const policy = store.policies.find((item) => item.id === claim.policyId);
      if (!policy) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_MESSAGE);
      }
      return structuredClone(toClaimDetail(claim, policy));
    },

    async getAudit(claimId: string): Promise<AuditEntry[]> {
      await waitLatency();
      const store = getStore();
      const entries = store.audit
        .filter((entry) => entry.claimId === claimId)
        .sort((a, b) => a.sequence - b.sequence);
      return structuredClone(entries);
    },

    async listAudit(): Promise<AuditEntry[]> {
      await waitLatency();
      const store = getStore();
      const entries = [...store.audit].sort((a, b) => {
        if (a.id < b.id) return -1;
        if (a.id > b.id) return 1;
        return 0;
      });
      return structuredClone(entries);
    },

    async submitDecision(decision: Decision): Promise<{ claim: ClaimDetail; entry: AuditEntry[] }> {
      await waitLatency();

      if (shouldSimulateOutage()) {
        throw new ServiceError('UNAVAILABLE', UNAVAILABLE_MESSAGE);
      }

      const store = getStore();
      const claimIndex = store.claims.findIndex((item) => item.id === decision.claimId);
      const currentClaim = claimIndex >= 0 ? store.claims[claimIndex] : undefined;
      if (!currentClaim) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_MESSAGE);
      }

      const auditMeta = {
        nextEntryNumber: nextAuditEntryNumber(store.audit),
        previousClaimSequence: previousClaimSequence(store.audit, currentClaim.id),
      };

      const now = new Date().toISOString();
      const result = applyDecision(currentClaim, decision, now, auditMeta);

      const policy = store.policies.find((item) => item.id === result.claim.policyId);
      if (!policy) {
        throw new ServiceError('NOT_FOUND', NOT_FOUND_MESSAGE);
      }

      // Replace the claim immutably and append the new audit entries.
      store.claims = store.claims.map((item, index) =>
        index === claimIndex ? result.claim : item,
      );
      store.audit = [...store.audit, ...result.entries];

      return {
        claim: structuredClone(toClaimDetail(result.claim, policy)),
        entry: structuredClone(result.entries),
      };
    },
  };
}
