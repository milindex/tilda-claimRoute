import type {
  AuditAction,
  AuditEntry,
  ClaimStatus,
  DecisionAction,
  DenialReason,
  Queue,
} from './types';

export const AUDIT_ACTOR = 'Reviewer (simulated)';

/** Maps a decision action to the audit action recorded for it (AGENT.md Section 6.5). */
export const AUDIT_ACTION_BY_DECISION: Record<DecisionAction, AuditAction> = {
  START_REVIEW: 'REVIEW_STARTED',
  REQUEST_INFO: 'INFO_REQUESTED',
  RECEIVE_INFO: 'INFO_RECEIVED',
  REROUTE: 'REROUTED',
  APPROVE: 'APPROVED',
  DENY: 'DENIED',
  ADD_NOTE: 'NOTE_ADDED',
};

export interface AuditMeta {
  /** Global audit entry number to use for the next entry (ID counter). */
  nextEntryNumber: number;
  /** Highest sequence already recorded for this claim (0 when none). */
  previousClaimSequence: number;
}

export function formatAuditEntryId(entryNumber: number): string {
  return `AUD-${String(entryNumber).padStart(6, '0')}`;
}

export interface CreateAuditEntryInput {
  /** 1-based global entry number; formatted as AUD-000001. */
  entryNumber: number;
  claimId: string;
  sequence: number;
  action: AuditAction;
  at: string;
  fromStatus: ClaimStatus | null;
  toStatus: ClaimStatus | null;
  fromQueue: Queue | null;
  toQueue: Queue | null;
  note?: string | null;
  denialReason?: DenialReason | null;
  approvedAmount?: number | null;
}

/** Pure builder for a single audit entry. Actor is always the simulated reviewer. */
export function createAuditEntry(input: CreateAuditEntryInput): AuditEntry {
  return {
    id: formatAuditEntryId(input.entryNumber),
    claimId: input.claimId,
    sequence: input.sequence,
    action: input.action,
    at: input.at,
    actor: AUDIT_ACTOR,
    fromStatus: input.fromStatus,
    toStatus: input.toStatus,
    fromQueue: input.fromQueue,
    toQueue: input.toQueue,
    note: input.note ?? null,
    denialReason: input.denialReason ?? null,
    approvedAmount: input.approvedAmount ?? null,
  };
}

/**
 * Append-only audit store. Exposes only `appendEntries` and `listEntries`.
 * All entries are copied on the way in and on the way out so callers cannot mutate
 * stored history, and existing entries are never changed or removed.
 */
export interface AuditStore {
  appendEntries(entries: readonly AuditEntry[]): void;
  listEntries(claimId?: string): AuditEntry[];
}

function cloneEntry(entry: AuditEntry): AuditEntry {
  return {
    id: entry.id,
    claimId: entry.claimId,
    sequence: entry.sequence,
    action: entry.action,
    at: entry.at,
    actor: entry.actor,
    fromStatus: entry.fromStatus,
    toStatus: entry.toStatus,
    fromQueue: entry.fromQueue,
    toQueue: entry.toQueue,
    note: entry.note,
    denialReason: entry.denialReason,
    approvedAmount: entry.approvedAmount,
  };
}

export function createAuditStore(initialEntries: readonly AuditEntry[] = []): AuditStore {
  const entries: AuditEntry[] = initialEntries.map((entry) => cloneEntry(entry));

  return {
    appendEntries(newEntries: readonly AuditEntry[]): void {
      for (const entry of newEntries) {
        entries.push(cloneEntry(entry));
      }
    },
    listEntries(claimId?: string): AuditEntry[] {
      const matching =
        claimId === undefined ? entries : entries.filter((entry) => entry.claimId === claimId);
      return matching.map((entry) => cloneEntry(entry));
    },
  };
}
