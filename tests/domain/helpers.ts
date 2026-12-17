import { expect } from 'vitest';

import { FLAG_LABELS } from '@/domain/constants';
import type { Claim, Document, Flag, FlagCode, Severity } from '@/domain/types';
import { ServiceError } from '@/services/errors';

export function first<T>(items: readonly T[]): T {
  const value = items[0];
  if (value === undefined) throw new Error('Expected at least one item.');
  return value;
}

export function makeDocument(overrides: Partial<Document> = {}): Document {
  return {
    id: 'DOC-0001-01',
    type: 'PHOTOS',
    label: 'Damage photos',
    addedAt: '2026-12-02T11:00:00.000Z',
    extractedIncidentDate: null,
    ...overrides,
  };
}

const DEFAULT_FLAG_SEVERITY: Record<FlagCode, Severity> = {
  DUPLICATE_SUSPECT: 'HIGH',
  EARLY_CLAIM: 'MEDIUM',
  AMOUNT_OUTLIER: 'MEDIUM',
  DOCUMENT_MISSING: 'MEDIUM',
  DOCUMENT_MISMATCH: 'HIGH',
  INJURY_INDICATED: 'HIGH',
};

export function makeFlag(code: FlagCode, overrides: Partial<Flag> = {}): Flag {
  return {
    code,
    severity: DEFAULT_FLAG_SEVERITY[code],
    label: FLAG_LABELS[code],
    detail: 'Test flag detail.',
    ...overrides,
  };
}

export function makeClaim(overrides: Partial<Claim> = {}): Claim {
  const claimedAmount = overrides.claimedAmount ?? 1000;
  const base: Claim = {
    id: 'CLM-2026-0001',
    policyId: 'POL-100001',
    claimantName: 'Test Claimant',
    type: 'AUTO',
    incidentDate: '2026-12-01',
    reportedAt: '2026-12-02T10:00:00.000Z',
    description: 'Test claim description for unit tests.',
    claimedAmount,
    injuryIndicated: false,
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
    updatedAt: '2026-12-02T10:01:00.000Z',
  };

  return { ...base, ...overrides };
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      const child = (value as Record<string, unknown>)[key];
      if (child !== null && typeof child === 'object') {
        deepFreeze(child);
      }
    }
    Object.freeze(value);
  }
  return value;
}

export function captureError(action: () => unknown): unknown {
  try {
    action();
  } catch (error) {
    return error;
  }
  throw new Error('Expected action to throw, but it returned normally.');
}

export function expectServiceError(
  action: () => unknown,
  code: ServiceError['code'],
): ServiceError {
  const error = captureError(action);
  expect(error).toBeInstanceOf(ServiceError);
  if (!(error instanceof ServiceError)) {
    throw new Error('Expected a ServiceError instance.');
  }
  expect(error.code).toBe(code);
  return error;
}
