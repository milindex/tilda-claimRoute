import { ServiceError } from '@/services/errors';

import { AUDIT_ACTION_BY_DECISION, createAuditEntry, type AuditMeta } from './audit';
import { NOTE_MIN_LENGTH } from './constants';
import { canTransition, nextStatus } from './lifecycle';
import {
  DENIAL_REASONS,
  QUEUES,
  type AuditEntry,
  type Claim,
  type Decision,
  type DenialReason,
  type Queue,
} from './types';

export type { AuditMeta };

const DEFAULT_AUDIT_META: AuditMeta = { nextEntryNumber: 1, previousClaimSequence: 0 };

function validationError(message: string): never {
  throw new ServiceError('VALIDATION_FAILED', message);
}

function requireNote(decision: Decision): string {
  const note = decision.note?.trim() ?? '';
  if (note.length < NOTE_MIN_LENGTH) {
    validationError(`Enter a note of at least ${NOTE_MIN_LENGTH} characters.`);
  }
  return note;
}

function optionalNote(note: string | undefined): string | null {
  if (typeof note !== 'string') return null;
  const trimmed = note.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isQueue(value: unknown): value is Queue {
  return typeof value === 'string' && (QUEUES as readonly string[]).includes(value);
}

function isDenialReason(value: unknown): value is DenialReason {
  return typeof value === 'string' && (DENIAL_REASONS as readonly string[]).includes(value);
}

/**
 * Applies a decision to a claim without mutating it (AGENT.md Section 6.4 and 21.0).
 *
 * Steps: optimistic version check, lifecycle transition check, precondition validation,
 * immutable claim update, and exactly one audit entry.
 *
 * `now` is an ISO datetime string. Errors are ServiceErrors with codes
 * VERSION_CONFLICT, INVALID_TRANSITION, or VALIDATION_FAILED.
 */
export function applyDecision(
  claim: Claim,
  decision: Decision,
  now: string,
  auditMeta: AuditMeta = DEFAULT_AUDIT_META,
): { claim: Claim; entries: AuditEntry[] } {
  // 1. Optimistic concurrency check.
  if (decision.expectedVersion !== claim.version) {
    throw new ServiceError(
      'VERSION_CONFLICT',
      'This claim was updated by someone else. Refresh to see the latest version.',
    );
  }

  // 2. Lifecycle check.
  if (!canTransition(claim.status, decision.action)) {
    throw new ServiceError(
      'INVALID_TRANSITION',
      "This action is not available for the claim's current status.",
    );
  }

  // 3. Preconditions.
  let requiredNote: string | null = null;
  let rerouteQueue: Queue | null = null;
  let approvedAmount: number | null = null;
  let denialReason: DenialReason | null = null;

  switch (decision.action) {
    case 'REQUEST_INFO':
      requiredNote = requireNote(decision);
      break;

    case 'RECEIVE_INFO':
      // Optional note; normalised below.
      break;

    case 'REROUTE': {
      if (decision.newQueue === undefined) {
        validationError('Choose a new queue for this claim.');
      }
      if (!isQueue(decision.newQueue)) {
        validationError('Choose a valid queue for this claim.');
      }
      if (decision.newQueue === claim.queue) {
        validationError('Choose a different queue from the current one.');
      }
      rerouteQueue = decision.newQueue;
      requiredNote = requireNote(decision);
      break;
    }

    case 'APPROVE': {
      const amount = decision.approvedAmount;
      if (typeof amount !== 'number' || !Number.isFinite(amount) || !Number.isInteger(amount)) {
        validationError('Enter the approved amount as a whole number of dollars.');
      }
      if (amount <= 0) {
        validationError('Approved amount must be greater than $0.');
      }
      if (amount > claim.claimedAmount) {
        validationError('Approved amount cannot be more than the claimed amount.');
      }
      approvedAmount = amount;
      break;
    }

    case 'DENY': {
      if (decision.denialReason === undefined) {
        validationError('Choose a denial reason.');
      }
      if (!isDenialReason(decision.denialReason)) {
        validationError('Choose a valid denial reason.');
      }
      denialReason = decision.denialReason;
      requiredNote = requireNote(decision);
      break;
    }

    case 'ADD_NOTE':
      requiredNote = requireNote(decision);
      break;

    case 'START_REVIEW':
      break;
  }

  // 4. Build the new claim immutably.
  const status = nextStatus(claim.status, decision.action);
  let queue: Queue = claim.queue;
  let reserveAmount = claim.reserveAmount;
  let nextApprovedAmount: number | null = claim.approvedAmount;
  let nextDenialReason: DenialReason | null = claim.denialReason;

  if (decision.action === 'REROUTE' && rerouteQueue !== null) {
    queue = rerouteQueue;
  }

  if (decision.action === 'APPROVE' && approvedAmount !== null) {
    nextApprovedAmount = approvedAmount;
    reserveAmount = approvedAmount;
    nextDenialReason = null;
  }

  if (decision.action === 'DENY' && denialReason !== null) {
    nextDenialReason = denialReason;
    reserveAmount = 0;
    nextApprovedAmount = null;
  }

  const newClaim: Claim = {
    ...claim,
    status,
    queue,
    reserveAmount,
    approvedAmount: nextApprovedAmount,
    denialReason: nextDenialReason,
    documents: claim.documents.map((document) => ({ ...document })),
    flags: claim.flags.map((flag) => ({ ...flag })),
    routingReasons: [...claim.routingReasons],
    version: claim.version + 1,
    updatedAt: now,
  };

  // 5. Build exactly one audit entry.
  const note = requiredNote ?? optionalNote(decision.note);
  const entry = createAuditEntry({
    entryNumber: auditMeta.nextEntryNumber,
    claimId: claim.id,
    sequence: auditMeta.previousClaimSequence + 1,
    action: AUDIT_ACTION_BY_DECISION[decision.action],
    at: now,
    fromStatus: claim.status,
    toStatus: newClaim.status,
    fromQueue: claim.queue,
    toQueue: newClaim.queue,
    note,
    denialReason: decision.action === 'DENY' ? denialReason : null,
    approvedAmount: decision.action === 'APPROVE' ? approvedAmount : null,
  });

  return { claim: newClaim, entries: [entry] };
}
