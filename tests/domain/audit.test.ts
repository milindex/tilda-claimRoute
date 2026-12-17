import { describe, expect, it } from 'vitest';

import {
  AUDIT_ACTION_BY_DECISION,
  AUDIT_ACTOR,
  createAuditEntry,
  createAuditStore,
  formatAuditEntryId,
} from '@/domain/audit';
import { DECISION_ACTIONS, type AuditEntry } from '@/domain/types';

import { deepFreeze, first } from './helpers';

function makeEntry(overrides: Partial<Parameters<typeof createAuditEntry>[0]> = {}): AuditEntry {
  return createAuditEntry({
    entryNumber: 1,
    claimId: 'CLM-2026-0001',
    sequence: 1,
    action: 'CLAIM_OPENED',
    at: '2026-12-02T10:00:00.000Z',
    fromStatus: null,
    toStatus: 'OPEN',
    fromQueue: null,
    toQueue: null,
    ...overrides,
  });
}

describe('6.5 audit — createAuditEntry and audit action mapping', () => {
  it('formats ids as AUD- plus six zero-padded digits', () => {
    expect(formatAuditEntryId(1)).toBe('AUD-000001');
    expect(formatAuditEntryId(123)).toBe('AUD-000123');
    expect(formatAuditEntryId(999999)).toBe('AUD-999999');
    expect(formatAuditEntryId(42)).toMatch(/^AUD-\d{6}$/);
  });

  it('builds an entry with the expected id, sequence, actor and defaulted optional fields', () => {
    const entry = makeEntry();

    expect(entry).toEqual({
      id: 'AUD-000001',
      claimId: 'CLM-2026-0001',
      sequence: 1,
      action: 'CLAIM_OPENED',
      at: '2026-12-02T10:00:00.000Z',
      actor: 'Reviewer (simulated)',
      fromStatus: null,
      toStatus: 'OPEN',
      fromQueue: null,
      toQueue: null,
      note: null,
      denialReason: null,
      approvedAmount: null,
    });
    expect(entry.actor).toBe(AUDIT_ACTOR);
    expect(AUDIT_ACTOR).toBe('Reviewer (simulated)');
  });

  it('stores provided note, denial reason and approved amount', () => {
    const entry = makeEntry({
      entryNumber: 42,
      claimId: 'CLM-2026-0002',
      sequence: 3,
      action: 'APPROVED',
      at: '2026-12-17T12:00:00.000Z',
      fromStatus: 'IN_REVIEW',
      toStatus: 'APPROVED',
      fromQueue: 'STANDARD',
      toQueue: 'STANDARD',
      note: 'Approved after review.',
      denialReason: 'NOT_COVERED',
      approvedAmount: 4200,
    });

    expect(entry.id).toBe('AUD-000042');
    expect(entry.sequence).toBe(3);
    expect(entry.note).toBe('Approved after review.');
    expect(entry.denialReason).toBe('NOT_COVERED');
    expect(entry.approvedAmount).toBe(4200);
  });

  it('maps all seven decision actions including ADD_NOTE to their audit actions', () => {
    expect(AUDIT_ACTION_BY_DECISION).toEqual({
      START_REVIEW: 'REVIEW_STARTED',
      REQUEST_INFO: 'INFO_REQUESTED',
      RECEIVE_INFO: 'INFO_RECEIVED',
      REROUTE: 'REROUTED',
      APPROVE: 'APPROVED',
      DENY: 'DENIED',
      ADD_NOTE: 'NOTE_ADDED',
    });
    expect(Object.keys(AUDIT_ACTION_BY_DECISION).sort()).toEqual([...DECISION_ACTIONS].sort());
  });
});

describe('6.5 audit — append-only audit store', () => {
  it('appends entries without mutating or throwing on deep-frozen existing entries', () => {
    const firstEntry = makeEntry({ entryNumber: 1, claimId: 'CLM-2026-0001', sequence: 1 });
    const secondEntry = makeEntry({ entryNumber: 2, claimId: 'CLM-2026-0001', sequence: 2 });
    const thirdEntry = makeEntry({
      entryNumber: 3,
      claimId: 'CLM-2026-0002',
      sequence: 1,
      action: 'ROUTED',
    });

    const initial = deepFreeze([firstEntry]);
    const initialSnapshot = structuredClone(initial);
    const store = createAuditStore(initial);
    const toAppend = deepFreeze([secondEntry, thirdEntry]);
    const toAppendSnapshot = structuredClone(toAppend);

    expect(() => store.appendEntries(toAppend)).not.toThrow();
    expect(initial).toEqual(initialSnapshot);
    expect(toAppend).toEqual(toAppendSnapshot);

    expect(store.listEntries()).toEqual([firstEntry, secondEntry, thirdEntry]);
  });

  it('lists entries for a claim in append order and returns [] for unknown claims', () => {
    const a1 = makeEntry({ entryNumber: 1, claimId: 'CLM-2026-0001', sequence: 1 });
    const b1 = makeEntry({ entryNumber: 2, claimId: 'CLM-2026-0002', sequence: 1 });
    const a2 = makeEntry({
      entryNumber: 3,
      claimId: 'CLM-2026-0001',
      sequence: 2,
      action: 'REVIEW_STARTED',
    });

    const store = createAuditStore([a1]);
    store.appendEntries([b1, a2]);

    expect(store.listEntries('CLM-2026-0001')).toEqual([a1, a2]);
    expect(store.listEntries('CLM-2026-0002')).toEqual([b1]);
    expect(store.listEntries('CLM-2026-9999')).toEqual([]);
    expect(store.listEntries()).toEqual([a1, b1, a2]);
  });

  it('appending adds entries to the store', () => {
    const store = createAuditStore();
    expect(store.listEntries()).toEqual([]);

    const entry = makeEntry({ entryNumber: 7, claimId: 'CLM-2026-0003', sequence: 1 });
    store.appendEntries([entry]);
    store.appendEntries([]);

    expect(store.listEntries('CLM-2026-0003')).toEqual([entry]);
    expect(store.listEntries()).toHaveLength(1);
  });

  it('returns copies so mutating returned arrays or entries cannot affect the store', () => {
    const entry = makeEntry({ entryNumber: 1, claimId: 'CLM-2026-0001', sequence: 1 });
    const store = createAuditStore([entry]);
    const expected = structuredClone(entry);

    const listed = store.listEntries('CLM-2026-0001');
    const returnedEntry = first(listed);
    returnedEntry.note = 'Tampered note';
    returnedEntry.action = 'DENIED';
    listed.push(makeEntry({ entryNumber: 99, claimId: 'CLM-2026-0001', sequence: 99 }));

    expect(store.listEntries('CLM-2026-0001')).toEqual([expected]);
    expect(store.listEntries()).toEqual([expected]);

    const all = store.listEntries();
    first(all).note = 'Tampered again';
    all.pop();
    expect(store.listEntries()).toEqual([expected]);
  });

  it('exposes only appendEntries and listEntries (no update or delete API)', () => {
    const store = createAuditStore();
    expect(Object.keys(store).sort()).toEqual(['appendEntries', 'listEntries']);
    expect('updateEntry' in store).toBe(false);
    expect('deleteEntry' in store).toBe(false);
    expect('removeEntry' in store).toBe(false);
    expect('clear' in store).toBe(false);
  });
});
