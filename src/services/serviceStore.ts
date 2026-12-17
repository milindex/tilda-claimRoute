import { buildDataset } from '@/data/seed';
import type { AuditEntry, Claim, Policy } from '@/domain/types';
import type { SavedView } from './claimService';

export interface ServiceStore {
  policies: Policy[];
  claims: Claim[];
  audit: AuditEntry[];
  views: SavedView[];
}

let store: ServiceStore | null = null;

/** Returns the module-level in-memory store, building the seeded dataset on first use. */
export function getStore(): ServiceStore {
  if (store === null) {
    store = { ...buildDataset(), views: [] };
  }
  return store;
}

/** Resets the store so the next getStore() rebuilds the seeded dataset (tests only). */
export function resetStore(): void {
  store = null;
}

/** Replaces the store with a supplied value (tests only). */
export function setStore(nextStore: ServiceStore): void {
  store = nextStore;
}
