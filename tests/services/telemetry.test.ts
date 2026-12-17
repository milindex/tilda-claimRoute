import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { AuditEntry } from '@/domain/types';
import { claimService, createClaimService, type ClaimService } from '@/services/claimService';
import { ServiceError } from '@/services/errors';
import { resetStore } from '@/services/serviceStore';
import {
  TELEMETRY_CAPACITY,
  createTelemetryBuffer,
  telemetry,
  withTelemetry,
  type TelemetryInput,
} from '@/services/telemetry';

import { enableFastMockServiceEnv } from '../helpers/serviceEnv';

function eventInput(index: number): TelemetryInput {
  return {
    method: 'listClaims',
    startedAt: new Date(Date.UTC(2026, 11, 17, 12, 0, index)).toISOString(),
    durationMs: index,
    status: 'ok',
    errorCode: null,
    claimId: null,
    version: null,
  };
}

function stubService(overrides: Partial<ClaimService> = {}): ClaimService {
  return { ...createClaimService(), ...overrides };
}

let restoreEnv: () => void = () => undefined;

beforeEach(() => {
  resetStore();
  restoreEnv = enableFastMockServiceEnv();
  telemetry.clear();
});

afterEach(() => {
  restoreEnv();
  resetStore();
  telemetry.clear();
});

describe('21.11 telemetry ring buffer', () => {
  it('has capacity 20 and evicts the oldest event when adding the 21st', () => {
    const buffer = createTelemetryBuffer();
    expect(TELEMETRY_CAPACITY).toBe(20);
    expect(buffer.capacity).toBe(20);

    const ids: number[] = [];
    for (let index = 1; index <= 21; index += 1) {
      ids.push(buffer.record(eventInput(index)).id);
    }

    expect(ids).toEqual(Array.from({ length: 21 }, (_, index) => index + 1));
    const events = buffer.list();
    expect(events).toHaveLength(20);
    expect(events.map((event) => event.id)).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 2),
    );
    expect(events.map((event) => event.durationMs)).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 2),
    );
    expect(events[0]?.startedAt).toBe(eventInput(2).startedAt);
    expect(events[19]?.startedAt).toBe(eventInput(21).startedAt);
  });

  it('supports custom capacities and keeps oldest-to-newest order', () => {
    const buffer = createTelemetryBuffer(3);
    expect(buffer.capacity).toBe(3);
    buffer.record(eventInput(1));
    buffer.record(eventInput(2));
    buffer.record(eventInput(3));
    buffer.record(eventInput(4));

    expect(buffer.list().map((event) => event.durationMs)).toEqual([2, 3, 4]);
  });

  it('clear empties the buffer, notifies once, and ids keep increasing', () => {
    const buffer = createTelemetryBuffer(5);
    let notifications = 0;
    const unsubscribe = buffer.subscribe(() => {
      notifications += 1;
    });

    const first = buffer.record(eventInput(1));
    expect(first.id).toBe(1);
    buffer.record(eventInput(2));
    expect(notifications).toBe(2);

    buffer.clear();
    expect(buffer.list()).toEqual([]);
    expect(notifications).toBe(3);

    buffer.clear();
    expect(notifications).toBe(3);

    const next = buffer.record(eventInput(3));
    expect(next.id).toBe(3);

    unsubscribe();
    buffer.record(eventInput(4));
    expect(notifications).toBe(4);
  });

  it('list returns a stable snapshot reference until the buffer changes', () => {
    const buffer = createTelemetryBuffer(5);
    const before = buffer.list();
    expect(buffer.list()).toBe(before);

    buffer.record(eventInput(1));
    const after = buffer.list();
    expect(after).not.toBe(before);
    expect(buffer.list()).toBe(after);

    buffer.clear();
    expect(buffer.list()).not.toBe(after);
  });
});

describe('21.11 withTelemetry', () => {
  it('wraps all five methods, records one ok event per call, and derives claimId/version', async () => {
    const buffer = createTelemetryBuffer();
    const tracked = withTelemetry(createClaimService(), buffer);

    const claims = await tracked.listClaims();
    expect(claims).toHaveLength(120);

    const detail = await tracked.getClaim('CLM-2026-0001');
    expect(detail.id).toBe('CLM-2026-0001');

    const audit = await tracked.getAudit('CLM-2026-0001');
    expect(audit.length).toBeGreaterThan(0);
    expect(audit[0]?.claimId).toBe('CLM-2026-0001');

    const allAudit = await tracked.listAudit();
    expect(allAudit.length).toBeGreaterThanOrEqual(audit.length);

    const result = await tracked.submitDecision({
      action: 'START_REVIEW',
      claimId: detail.id,
      expectedVersion: detail.version,
    });
    expect(result.claim.version).toBe(detail.version + 1);

    const events = buffer.list();
    expect(events).toHaveLength(5);
    expect(events.map((event) => event.method)).toEqual([
      'listClaims',
      'getClaim',
      'getAudit',
      'listAudit',
      'submitDecision',
    ]);
    expect(events.map((event) => event.id)).toEqual([1, 2, 3, 4, 5]);

    for (const event of events) {
      expect(event.status).toBe('ok');
      expect(event.errorCode).toBeNull();
      expect(Number.isFinite(event.durationMs)).toBe(true);
      expect(event.durationMs).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(Date.parse(event.startedAt))).toBe(true);
    }

    expect(events[0]).toMatchObject({ claimId: null, version: null });
    expect(events[1]).toMatchObject({ claimId: 'CLM-2026-0001', version: detail.version });
    expect(events[2]).toMatchObject({ claimId: 'CLM-2026-0001', version: null });
    expect(events[3]).toMatchObject({ claimId: null, version: null });
    expect(events[4]).toMatchObject({
      claimId: 'CLM-2026-0001',
      version: result.claim.version,
    });
  });

  it('returns the underlying result object unchanged', async () => {
    const buffer = createTelemetryBuffer();
    const sentinel: AuditEntry[] = [];
    const tracked = withTelemetry(stubService({ listAudit: async () => sentinel }), buffer);

    const result = await tracked.listAudit();
    expect(result).toBe(sentinel);
  });

  it('records the ServiceError code and rethrows the exact same error object', async () => {
    const buffer = createTelemetryBuffer();
    const notFound = new ServiceError('NOT_FOUND', 'This claim could not be found.');
    const tracked = withTelemetry(
      stubService({ getClaim: () => Promise.reject(notFound) }),
      buffer,
    );

    await expect(tracked.getClaim('CLM-2026-9999')).rejects.toBe(notFound);

    const events = buffer.list();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      method: 'getClaim',
      status: 'error',
      errorCode: 'NOT_FOUND',
      claimId: 'CLM-2026-9999',
      version: null,
    });
  });

  it('records NOT_FOUND for the real mock service and VERSION_CONFLICT with expectedVersion', async () => {
    const buffer = createTelemetryBuffer();
    const tracked = withTelemetry(createClaimService(), buffer);

    await expect(tracked.getClaim('CLM-2026-9999')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      tracked.submitDecision({
        action: 'START_REVIEW',
        claimId: 'CLM-2026-0001',
        expectedVersion: 1,
      }),
    ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });

    const events = buffer.list();
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      method: 'getClaim',
      status: 'error',
      errorCode: 'NOT_FOUND',
      claimId: 'CLM-2026-9999',
      version: null,
    });
    expect(events[1]).toMatchObject({
      method: 'submitDecision',
      status: 'error',
      errorCode: 'VERSION_CONFLICT',
      claimId: 'CLM-2026-0001',
      version: 1,
    });
  });

  it('records errorCode null for a non-ServiceError failure and rethrows it unchanged', async () => {
    const buffer = createTelemetryBuffer();
    const boom = new Error('boom');
    const tracked = withTelemetry(stubService({ listClaims: () => Promise.reject(boom) }), buffer);

    await expect(tracked.listClaims()).rejects.toBe(boom);

    const events = buffer.list();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      method: 'listClaims',
      status: 'error',
      errorCode: null,
      claimId: null,
      version: null,
    });
  });

  it('uses the shared telemetry singleton by default', async () => {
    expect(telemetry.capacity).toBe(20);
    const tracked = withTelemetry(stubService());

    await tracked.listAudit();

    expect(telemetry.list()).toHaveLength(1);
    expect(telemetry.list()[0]).toMatchObject({
      method: 'listAudit',
      status: 'ok',
      claimId: null,
      version: null,
    });
  });

  it('wires the claimService singleton through telemetry', async () => {
    await claimService.getClaim('CLM-2026-0001');

    expect(telemetry.list()).toHaveLength(1);
    expect(telemetry.list()[0]).toMatchObject({
      method: 'getClaim',
      status: 'ok',
      claimId: 'CLM-2026-0001',
      version: 3,
    });
  });
});
