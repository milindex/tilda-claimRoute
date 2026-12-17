import type { SortDirection, SortField } from '@/domain/selectors';
import type { ClaimType } from '@/domain/types';

export const CLAIM_TYPE_LABELS: Record<ClaimType, string> = {
  AUTO: 'Auto',
  PROPERTY: 'Property',
};

export interface SortOption {
  value: SortField;
  label: string;
  direction: SortDirection;
}

/** Toolbar sort choices and the direction each one applies (AGENT.md Section 10.2.2). */
export const SORT_OPTIONS: readonly SortOption[] = [
  { value: 'age', label: 'Oldest first (age)', direction: 'asc' },
  { value: 'amount', label: 'Highest amount', direction: 'desc' },
  { value: 'priority', label: 'Highest priority', direction: 'asc' },
  { value: 'updated', label: 'Recently updated', direction: 'desc' },
];

export function isSortField(value: string | null): value is SortField {
  return value === 'age' || value === 'amount' || value === 'priority' || value === 'updated';
}

export function defaultSortDirection(field: SortField): SortDirection {
  switch (field) {
    case 'age':
      return 'asc';
    case 'amount':
      return 'desc';
    case 'priority':
      return 'asc';
    case 'updated':
      return 'desc';
  }
}
