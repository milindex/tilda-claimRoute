import { ServiceError } from '@/services/errors';

import { DECISION_ACTIONS, type ClaimStatus, type DecisionAction } from './types';

const INVALID_TRANSITION_MESSAGE = "This action is not available for the claim's current status.";

/**
 * Allowed status transitions (AGENT.md Section 6.3 and 21.0).
 * ADD_NOTE is allowed in every non-terminal status and leaves the status unchanged.
 * APPROVED and DENIED are terminal: they have no outgoing transitions.
 */
const TRANSITIONS: Record<ClaimStatus, Partial<Record<DecisionAction, ClaimStatus>>> = {
  OPEN: {
    START_REVIEW: 'IN_REVIEW',
    ADD_NOTE: 'OPEN',
  },
  IN_REVIEW: {
    REQUEST_INFO: 'INFO_REQUESTED',
    REROUTE: 'OPEN',
    APPROVE: 'APPROVED',
    DENY: 'DENIED',
    ADD_NOTE: 'IN_REVIEW',
  },
  INFO_REQUESTED: {
    RECEIVE_INFO: 'IN_REVIEW',
    ADD_NOTE: 'INFO_REQUESTED',
  },
  APPROVED: {},
  DENIED: {},
};

/** Actions available for the given status, in DECISION_ACTIONS order. */
export function allowedActions(status: ClaimStatus): DecisionAction[] {
  const transitions = TRANSITIONS[status];
  return DECISION_ACTIONS.filter((action) => transitions[action] !== undefined);
}

export function canTransition(status: ClaimStatus, action: DecisionAction): boolean {
  return TRANSITIONS[status][action] !== undefined;
}

/**
 * Returns the status that results from applying `action` in `status`.
 * Throws ServiceError('INVALID_TRANSITION') when the transition is not allowed.
 */
export function nextStatus(status: ClaimStatus, action: DecisionAction): ClaimStatus {
  const next = TRANSITIONS[status][action];
  if (next === undefined) {
    throw new ServiceError('INVALID_TRANSITION', INVALID_TRANSITION_MESSAGE);
  }
  return next;
}
