import { createAuditEntry } from '@/domain/audit';
import { AMOUNT_RANGE } from '@/domain/constants';
import { applyDecision } from '@/domain/decisions';
import { computeFlags } from '@/domain/flags';
import { routeClaim } from '@/domain/routing';
import type { AuditEntry, Claim, ClaimStatus, Decision, Policy } from '@/domain/types';

import type {
  ClaimDetail,
  ClaimListItem,
  ClaimService,
  CreateClaimInput,
  SaveViewInput,
  SavedView,
} from './claimService';
import { ServiceError } from './errors';
import { getStore } from './serviceStore';

const DEFAULT_LATENCY_MIN_MS = 300;
const DEFAULT_LATENCY_MAX_MS = 900;
const DEFAULT_FAILURE_RATE = 0.05;
const NOT_FOUND_MESSAGE = 'This claim could not be found.';
const UNAVAILABLE_MESSAGE = 'Simulated service outage. Please retry.';
const VIEW_NAME_MIN_LENGTH = 2;
const VIEW_NAME_MAX_LENGTH = 40;
const VIEW_QUERY_MAX_LENGTH = 2000;
const VIEW_NAME_ERROR = 'View name must be between 2 and 40 characters.';
const VIEW_NOT_FOUND_MESSAGE = 'This saved view could not be found.';
const VIEW_QUERY_ERROR = `View query must be ${VIEW_QUERY_MAX_LENGTH} characters or fewer.`;
const VIEW_QUERY_CONTROL_CHAR_ERROR = 'View query contains unsupported characters.';
const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F]/;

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

const OPEN_STATUSES: readonly ClaimStatus[] = ['OPEN', 'IN_REVIEW', 'INFO_REQUESTED'];

function validationError(message: string): never {
  throw new ServiceError('VALIDATION_FAILED', message);
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function nextClaimId(claims: readonly Claim[]): string {
  let max = 0;
  for (const claim of claims) {
    const match = /^CLM-2026-(\d+)$/.exec(claim.id);
    if (!match) continue;
    const digits = match[1];
    if (digits === undefined) continue;
    const value = Number(digits);
    if (Number.isFinite(value) && value > max) max = value;
  }
  return `CLM-2026-${String(max + 1).padStart(4, '0')}`;
}

function nextViewId(views: readonly SavedView[]): string {
  let max = 0;
  for (const view of views) {
    const match = /^VIEW-(\d+)$/.exec(view.id);
    if (!match) continue;
    const digits = match[1];
    if (digits === undefined) continue;
    const value = Number(digits);
    if (Number.isFinite(value) && value > max) max = value;
  }
  return `VIEW-${String(max + 1).padStart(6, '0')}`;
}

function normalizeViewQuery(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (trimmed.length === 0) return '';
  if (trimmed.length > VIEW_QUERY_MAX_LENGTH) {
    validationError(VIEW_QUERY_ERROR);
  }
  if (CONTROL_CHAR_PATTERN.test(trimmed)) {
    validationError(VIEW_QUERY_CONTROL_CHAR_ERROR);
  }
  return trimmed.startsWith('?') ? trimmed : `?${trimmed}`;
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

    async saveView(input: SaveViewInput): Promise<SavedView> {
      await waitLatency();

      const name = typeof input.name === 'string' ? input.name.trim() : '';
      if (name.length < VIEW_NAME_MIN_LENGTH || name.length > VIEW_NAME_MAX_LENGTH) {
        validationError(VIEW_NAME_ERROR);
      }
      const query = normalizeViewQuery(input.query);

      const store = getStore();
      const saved: SavedView = {
        id: nextViewId(store.views),
        name,
        query,
        createdAt: new Date().toISOString(),
      };
      store.views = [...store.views, saved];
      return structuredClone(saved);
    },

    async listViews(): Promise<SavedView[]> {
      await waitLatency();
      const store = getStore();
      const views = [...store.views].sort((a, b) => {
        if (a.id < b.id) return -1;
        if (a.id > b.id) return 1;
        return 0;
      });
      return structuredClone(views);
    },

    async deleteView(id: string): Promise<void> {
      await waitLatency();
      const store = getStore();
      if (!store.views.some((view) => view.id === id)) {
        throw new ServiceError('NOT_FOUND', VIEW_NOT_FOUND_MESSAGE);
      }
      store.views = store.views.filter((view) => view.id !== id);
    },

    async createClaim(input: CreateClaimInput): Promise<ClaimDetail> {
      await waitLatency();

      const claimantName = typeof input.claimantName === 'string' ? input.claimantName.trim() : '';
      if (claimantName.length < 2 || claimantName.length > 100) {
        validationError("Enter the claimant's name (2 to 100 characters).");
      }

      const policyId =
        typeof input.policyId === 'string' ? input.policyId.trim().toUpperCase() : '';
      if (!/^POL-\d{6}$/.test(policyId)) {
        validationError('Policy ID must look like POL-123456.');
      }

      if (input.type !== 'AUTO' && input.type !== 'PROPERTY') {
        validationError('Choose a valid claim type.');
      }

      const incidentDate = typeof input.incidentDate === 'string' ? input.incidentDate.trim() : '';
      if (!isValidIsoDate(incidentDate)) {
        validationError('Enter a valid incident date.');
      }

      const nowIso = new Date().toISOString();
      if (incidentDate > nowIso.slice(0, 10)) {
        validationError('Incident date cannot be in the future.');
      }

      const description = typeof input.description === 'string' ? input.description.trim() : '';
      if (description.length < 10 || description.length > 1000) {
        validationError('Enter a description of 10 to 1000 characters.');
      }

      const { claimedAmount } = input;
      if (
        typeof claimedAmount !== 'number' ||
        !Number.isInteger(claimedAmount) ||
        claimedAmount <= 0 ||
        claimedAmount > 10_000_000
      ) {
        validationError('Enter the claimed amount as a whole number of dollars greater than 0.');
      }

      const injuryIndicated = input.injuryIndicated === true;
      const store = getStore();

      const existingPolicy = store.policies.find((item) => item.id === policyId);
      let policy: Policy;
      if (existingPolicy) {
        if (existingPolicy.productType !== input.type) {
          validationError("Claim type does not match the existing policy's product type.");
        }
        policy = existingPolicy;
      } else {
        const startDate =
          typeof input.policyStartDate === 'string' ? input.policyStartDate.trim() : '';
        if (!isValidIsoDate(startDate)) {
          validationError('Enter a valid policy start date for the new policy.');
        }
        if (startDate > incidentDate) {
          validationError('Policy start date cannot be after the incident date.');
        }
        policy = {
          id: policyId,
          holderName: claimantName,
          productType: input.type,
          startDate,
          city: 'Unknown',
          state: 'NA',
        };
        store.policies = [...store.policies, policy];
      }

      const claimId = nextClaimId(store.claims);
      const otherOpenClaims = store.claims.filter(
        (other) => other.policyId === policyId && OPEN_STATUSES.includes(other.status),
      );

      const baseClaim: Claim = {
        id: claimId,
        policyId,
        claimantName,
        type: policy.productType,
        incidentDate,
        reportedAt: nowIso,
        description,
        claimedAmount,
        injuryIndicated,
        documents: [],
        status: 'OPEN',
        queue: 'FAST_TRACK',
        reserveAmount: claimedAmount,
        approvedAmount: null,
        denialReason: null,
        flags: [],
        routingReasons: [],
        version: 1,
        isSimulatedFixture: false,
        updatedAt: nowIso,
      };

      const flags = computeFlags(baseClaim, {
        policyStartDate: policy.startDate,
        otherOpenClaims,
        medianAmountForType: AMOUNT_RANGE[policy.productType].median,
      });
      const routing = routeClaim(baseClaim, flags);

      const nextEntryNumber = nextAuditEntryNumber(store.audit);
      const entries: AuditEntry[] = [
        createAuditEntry({
          entryNumber: nextEntryNumber,
          claimId,
          sequence: 1,
          action: 'CLAIM_OPENED',
          at: nowIso,
          fromStatus: null,
          toStatus: 'OPEN',
          fromQueue: null,
          toQueue: null,
        }),
        createAuditEntry({
          entryNumber: nextEntryNumber + 1,
          claimId,
          sequence: 2,
          action: 'ROUTED',
          at: nowIso,
          fromStatus: 'OPEN',
          toStatus: 'OPEN',
          fromQueue: null,
          toQueue: routing.queue,
        }),
      ];

      const claim: Claim = {
        ...baseClaim,
        queue: routing.queue,
        flags,
        routingReasons: routing.reasons,
        version: 1 + entries.length,
      };

      store.claims = [...store.claims, claim].sort((a, b) =>
        a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
      );
      store.audit = [...store.audit, ...entries];

      return structuredClone(toClaimDetail(claim, policy));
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
