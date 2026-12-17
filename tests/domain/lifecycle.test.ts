import { describe, expect, it } from 'vitest';

import { allowedActions, canTransition, nextStatus } from '@/domain/lifecycle';
import { CLAIM_STATUSES, DECISION_ACTIONS } from '@/domain/types';
import type { ClaimStatus, DecisionAction } from '@/domain/types';

import { expectServiceError } from './helpers';

const ALLOWED_TRANSITIONS: ReadonlyArray<readonly [ClaimStatus, DecisionAction, ClaimStatus]> = [
  ['OPEN', 'START_REVIEW', 'IN_REVIEW'],
  ['IN_REVIEW', 'REQUEST_INFO', 'INFO_REQUESTED'],
  ['INFO_REQUESTED', 'RECEIVE_INFO', 'IN_REVIEW'],
  ['IN_REVIEW', 'REROUTE', 'OPEN'],
  ['IN_REVIEW', 'APPROVE', 'APPROVED'],
  ['IN_REVIEW', 'DENY', 'DENIED'],
];

describe('6.3 / 21.0 lifecycle — allowed transitions', () => {
  it('allows every row of the lifecycle table via canTransition, nextStatus and allowedActions', () => {
    for (const [from, action, to] of ALLOWED_TRANSITIONS) {
      expect(canTransition(from, action)).toBe(true);
      expect(nextStatus(from, action)).toBe(to);
      expect(allowedActions(from)).toContain(action);
    }
  });

  it('allows ADD_NOTE in every non-terminal status and leaves status unchanged', () => {
    const nonTerminal: ClaimStatus[] = ['OPEN', 'IN_REVIEW', 'INFO_REQUESTED'];
    for (const status of nonTerminal) {
      expect(canTransition(status, 'ADD_NOTE')).toBe(true);
      expect(nextStatus(status, 'ADD_NOTE')).toBe(status);
      expect(allowedActions(status)).toContain('ADD_NOTE');
    }
  });

  it('treats APPROVED and DENIED as terminal with no allowed actions', () => {
    for (const status of ['APPROVED', 'DENIED'] as const) {
      expect(allowedActions(status)).toEqual([]);
      for (const action of DECISION_ACTIONS) {
        expect(canTransition(status, action)).toBe(false);
        expectServiceError(() => nextStatus(status, action), 'INVALID_TRANSITION');
      }
    }
  });

  it('rejects disallowed combinations with INVALID_TRANSITION', () => {
    const disallowed: ReadonlyArray<readonly [ClaimStatus, DecisionAction]> = [
      ['OPEN', 'APPROVE'],
      ['OPEN', 'DENY'],
      ['OPEN', 'REQUEST_INFO'],
      ['OPEN', 'REROUTE'],
      ['OPEN', 'RECEIVE_INFO'],
      ['INFO_REQUESTED', 'APPROVE'],
      ['INFO_REQUESTED', 'START_REVIEW'],
      ['IN_REVIEW', 'START_REVIEW'],
      ['IN_REVIEW', 'RECEIVE_INFO'],
      ['APPROVED', 'ADD_NOTE'],
      ['APPROVED', 'START_REVIEW'],
      ['DENIED', 'START_REVIEW'],
      ['DENIED', 'ADD_NOTE'],
    ];

    for (const [from, action] of disallowed) {
      expect(canTransition(from, action)).toBe(false);
      const error = expectServiceError(() => nextStatus(from, action), 'INVALID_TRANSITION');
      expect(error.message).toBe("This action is not available for the claim's current status.");
    }
  });

  it('returns allowedActions in DECISION_ACTIONS order', () => {
    expect(allowedActions('IN_REVIEW')).toEqual([
      'REQUEST_INFO',
      'REROUTE',
      'APPROVE',
      'DENY',
      'ADD_NOTE',
    ]);
    expect(allowedActions('OPEN')).toEqual(['START_REVIEW', 'ADD_NOTE']);
    expect(allowedActions('INFO_REQUESTED')).toEqual(['RECEIVE_INFO', 'ADD_NOTE']);

    for (const status of CLAIM_STATUSES) {
      const expected = DECISION_ACTIONS.filter((action) => canTransition(status, action));
      expect(allowedActions(status)).toEqual([...expected]);
    }
  });
});
