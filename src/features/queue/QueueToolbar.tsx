'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { MultiSelectFilter } from '@/components/shared/MultiSelectFilter';
import { FLAG_LABELS, QUEUE_LABELS, SEARCH_DEBOUNCE_MS, STATUS_LABELS } from '@/domain/constants';
import type { SortField, SortState } from '@/domain/selectors';
import {
  CLAIM_STATUSES,
  CLAIM_TYPES,
  FLAG_CODES,
  QUEUES,
  type ClaimStatus,
  type ClaimType,
  type FlagCode,
  type Queue,
} from '@/domain/types';
import { CLAIM_TYPE_LABELS, SORT_OPTIONS, isSortField } from './queueOptions';

export interface QueueToolbarProps {
  q: string;
  status: ClaimStatus[];
  queue: Queue[];
  type: ClaimType[];
  flag: FlagCode[];
  sort: SortState;
  hasActiveFilters: boolean;
  onQChange: (q: string) => void;
  onStatusChange: (status: ClaimStatus[]) => void;
  onQueueChange: (queue: Queue[]) => void;
  onTypeChange: (type: ClaimType[]) => void;
  onFlagChange: (flag: FlagCode[]) => void;
  onSortFieldChange: (field: SortField) => void;
  onSortDirectionToggle: () => void;
  onClearFilters: () => void;
}

const STATUS_OPTIONS = CLAIM_STATUSES.map((status) => ({
  value: status,
  label: STATUS_LABELS[status],
}));

const QUEUE_OPTIONS = QUEUES.map((queue) => ({
  value: queue,
  label: QUEUE_LABELS[queue],
}));

const TYPE_OPTIONS = CLAIM_TYPES.map((type) => ({
  value: type,
  label: CLAIM_TYPE_LABELS[type],
}));

const FLAG_OPTIONS = FLAG_CODES.map((flag) => ({
  value: flag,
  label: FLAG_LABELS[flag],
}));

function isClaimStatus(value: string): value is ClaimStatus {
  return (CLAIM_STATUSES as readonly string[]).includes(value);
}

function isQueue(value: string): value is Queue {
  return (QUEUES as readonly string[]).includes(value);
}

function isClaimType(value: string): value is ClaimType {
  return (CLAIM_TYPES as readonly string[]).includes(value);
}

function isFlagCode(value: string): value is FlagCode {
  return (FLAG_CODES as readonly string[]).includes(value);
}

/** Search, filter, sort, and clear controls for the queue (AGENT.md Section 10.2.2). */
export function QueueToolbar({
  q,
  status,
  queue,
  type,
  flag,
  sort,
  hasActiveFilters,
  onQChange,
  onStatusChange,
  onQueueChange,
  onTypeChange,
  onFlagChange,
  onSortFieldChange,
  onSortDirectionToggle,
  onClearFilters,
}: QueueToolbarProps) {
  const [searchText, setSearchText] = useState(q);
  const committedSearchRef = useRef(q);

  // Sync the input when the URL changes from outside (back/forward, clear filters).
  useEffect(() => {
    if (q !== committedSearchRef.current) {
      committedSearchRef.current = q;
      setSearchText(q);
    }
  }, [q]);

  // Debounce URL updates while typing.
  useEffect(() => {
    if (searchText === committedSearchRef.current) return;
    const timer = window.setTimeout(() => {
      if (searchText === committedSearchRef.current) return;
      committedSearchRef.current = searchText;
      onQChange(searchText);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchText, onQChange]);

  const handleClearSearch = () => {
    committedSearchRef.current = '';
    setSearchText('');
    onQChange('');
  };

  const ascending = sort.direction === 'asc';
  const directionLabel = ascending
    ? 'Sort direction: ascending. Switch to descending.'
    : 'Sort direction: descending. Switch to ascending.';

  return (
    <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
      <div className="flex min-w-0 flex-col gap-1.5 md:w-80">
        <Label htmlFor="queue-search">Search claims</Label>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="queue-search"
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Claim ID, claimant, policy, or description"
            maxLength={80}
            autoComplete="off"
            className="min-h-11 pr-12 pl-8 text-sm md:min-h-8"
          />
          {searchText.length > 0 ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={handleClearSearch}
              className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out md:size-8"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : null}
        </div>
      </div>

      <MultiSelectFilter
        id="filter-status"
        label="Status"
        options={STATUS_OPTIONS}
        selected={status}
        onChange={(next) => onStatusChange(next.filter(isClaimStatus))}
      />

      <MultiSelectFilter
        id="filter-queue"
        label="Queue"
        options={QUEUE_OPTIONS}
        selected={queue}
        onChange={(next) => onQueueChange(next.filter(isQueue))}
      />

      <MultiSelectFilter
        id="filter-type"
        label="Type"
        options={TYPE_OPTIONS}
        selected={type}
        onChange={(next) => onTypeChange(next.filter(isClaimType))}
      />

      <MultiSelectFilter
        id="filter-flag"
        label="Flag"
        options={FLAG_OPTIONS}
        selected={flag}
        onChange={(next) => onFlagChange(next.filter(isFlagCode))}
      />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="queue-sort">Sort by</Label>
        <div className="flex items-center gap-2">
          <Select
            items={SORT_OPTIONS}
            value={sort.field}
            onValueChange={(next) => {
              if (isSortField(next)) {
                onSortFieldChange(next);
              }
            }}
          >
            <SelectTrigger
              id="queue-sort"
              aria-label="Sort by"
              className="min-h-11 w-full min-w-0 flex-1 md:min-h-8 md:w-[190px] md:flex-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value} className="min-h-11 md:min-h-8">
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={directionLabel}
            title={directionLabel}
            onClick={onSortDirectionToggle}
            className="min-h-11 min-w-11 md:min-h-8 md:min-w-8"
          >
            {ascending ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
          </Button>
        </div>
      </div>

      {hasActiveFilters ? (
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            committedSearchRef.current = '';
            setSearchText('');
            onClearFilters();
          }}
          className="min-h-11 md:min-h-8"
        >
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}
