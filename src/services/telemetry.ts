import type { ClaimService } from './claimService';
import { ServiceError } from './errors';

/**
 * Ring-buffer telemetry for ClaimService calls (AGENT.md Section 21.11).
 * Keeps the most recent TELEMETRY_CAPACITY events and notifies subscribers so the
 * debug panel can read it via useSyncExternalStore.
 */
export const TELEMETRY_CAPACITY = 20;

export type TelemetryMethod = keyof ClaimService;

export interface TelemetryEvent {
  /** Unique, increasing within a buffer. */
  id: number;
  method: TelemetryMethod;
  /** ISO 8601 datetime when the call started. */
  startedAt: string;
  /** Wall-clock duration of the call in milliseconds (non-negative). */
  durationMs: number;
  status: 'ok' | 'error';
  /** ServiceError code on failure, otherwise null. */
  errorCode: string | null;
  claimId: string | null;
  version: number | null;
}

export type TelemetryInput = Omit<TelemetryEvent, 'id'>;

export interface TelemetryBuffer {
  readonly capacity: number;
  /** Adds an event, evicting the oldest when at capacity, and notifies subscribers. */
  record(event: TelemetryInput): TelemetryEvent;
  /** Snapshot ordered oldest to newest. Stable reference until the buffer changes. */
  list(): TelemetryEvent[];
  /** Removes all events and notifies subscribers. The id counter keeps increasing. */
  clear(): void;
  /** Registers a change listener; returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export function createTelemetryBuffer(capacity: number = TELEMETRY_CAPACITY): TelemetryBuffer {
  const limit = Number.isFinite(capacity) ? Math.max(1, Math.floor(capacity)) : TELEMETRY_CAPACITY;
  let events: TelemetryEvent[] = [];
  let nextId = 1;
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of [...listeners]) {
      listener();
    }
  }

  return {
    capacity: limit,

    record(input: TelemetryInput): TelemetryEvent {
      const event: TelemetryEvent = { id: nextId, ...input };
      nextId += 1;
      const overflow = events.length + 1 - limit;
      events = overflow > 0 ? [...events.slice(overflow), event] : [...events, event];
      notify();
      return event;
    },

    list(): TelemetryEvent[] {
      return events;
    },

    clear(): void {
      if (events.length === 0) return;
      events = [];
      notify();
    },

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Default singleton buffer used by the app's claimService and the debug panel. */
export const telemetry: TelemetryBuffer = createTelemetryBuffer(TELEMETRY_CAPACITY);

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function elapsedMs(startedMs: number): number {
  const elapsed = nowMs() - startedMs;
  if (!Number.isFinite(elapsed) || elapsed < 0) return 0;
  return Math.round(elapsed * 100) / 100;
}

interface TrackFields<T> {
  claimId: string | null | ((result: T) => string | null);
  /** Version recorded on success; omitted/null means null. */
  version?: (result: T) => number | null;
  /** Version recorded on failure (submitDecision records the decision's expectedVersion). */
  failureVersion?: number | null;
}

/**
 * Wraps a ClaimService so every method call records exactly one telemetry event.
 * Results are returned unchanged; errors are rethrown as the exact same object.
 *
 * Field conventions:
 * - listClaims / listAudit / saveView / listViews / deleteView: claimId = null, version = null.
 * - getClaim(id): claimId = id; version = returned claim's version on success, null on failure.
 * - getAudit(claimId): claimId = passed id; version = null.
 * - submitDecision(decision): claimId = decision.claimId; version = returned claim's version on
 *   success, or decision.expectedVersion on failure.
 */
export function withTelemetry(
  service: ClaimService,
  buffer: TelemetryBuffer = telemetry,
): ClaimService {
  async function track<T>(
    method: TelemetryMethod,
    fields: TrackFields<T>,
    run: () => Promise<T>,
  ): Promise<T> {
    const startedAt = new Date().toISOString();
    const startedMs = nowMs();
    try {
      const result = await run();
      buffer.record({
        method,
        startedAt,
        durationMs: elapsedMs(startedMs),
        status: 'ok',
        errorCode: null,
        claimId: typeof fields.claimId === 'function' ? fields.claimId(result) : fields.claimId,
        version: fields.version ? fields.version(result) : null,
      });
      return result;
    } catch (error) {
      buffer.record({
        method,
        startedAt,
        durationMs: elapsedMs(startedMs),
        status: 'error',
        errorCode: error instanceof ServiceError ? error.code : null,
        claimId: typeof fields.claimId === 'function' ? null : fields.claimId,
        version: fields.failureVersion ?? null,
      });
      throw error;
    }
  }

  return {
    listClaims: () => track('listClaims', { claimId: null }, () => service.listClaims()),

    getClaim: (id: string) =>
      track('getClaim', { claimId: id, version: (result) => result.version }, () =>
        service.getClaim(id),
      ),

    getAudit: (claimId: string) => track('getAudit', { claimId }, () => service.getAudit(claimId)),

    listAudit: () => track('listAudit', { claimId: null }, () => service.listAudit()),

    createClaim: (input) =>
      track(
        'createClaim',
        { claimId: (result) => result.id, version: (result) => result.version },
        () => service.createClaim(input),
      ),

    submitDecision: (decision) =>
      track(
        'submitDecision',
        {
          claimId: decision.claimId,
          version: (result) => result.claim.version,
          failureVersion: decision.expectedVersion,
        },
        () => service.submitDecision(decision),
      ),

    saveView: (input) => track('saveView', { claimId: null }, () => service.saveView(input)),

    listViews: () => track('listViews', { claimId: null }, () => service.listViews()),

    deleteView: (id: string) =>
      track('deleteView', { claimId: null }, () => service.deleteView(id)),
  };
}
