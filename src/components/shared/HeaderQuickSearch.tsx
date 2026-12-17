'use client';

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { cn } from '@/lib/cn';
import { getServiceErrorMessage } from '@/lib/format';
import { claimService } from '@/services/claimService';

const MAX_RESULTS = 8;

export interface HeaderQuickSearchProps {
  className?: string;
}

/**
 * Header quick search across claim ID and claimant name through the claim service.
 * Matches every whitespace-separated token against "claim id + claimant name", so either
 * field (or a combination such as "0002 priya") finds the claim.
 */
export function HeaderQuickSearch({ className }: HeaderQuickSearchProps) {
  const pathname = usePathname();
  const router = useRouter();
  const enabled = pathname !== '/login';
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const deferredQuery = useDeferredValue(query);

  const {
    data: claims,
    isPending,
    isError,
    error,
  } = useQuery({
    queryKey: ['claims'],
    queryFn: () => claimService.listClaims(),
    staleTime: 30_000,
    enabled,
  });

  const trimmed = deferredQuery.trim().toLowerCase();
  const results = useMemo(() => {
    if (!claims || trimmed.length === 0) return [];
    const tokens = trimmed.split(/\s+/);
    return claims
      .filter((claim) => {
        const haystack = `${claim.id} ${claim.claimantName}`.toLowerCase();
        return tokens.every((token) => haystack.includes(token));
      })
      .slice(0, MAX_RESULTS);
  }, [claims, trimmed]);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        containerRef.current &&
        !containerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open]);

  if (!enabled) return null;

  const hasQuery = query.trim().length > 0;
  const showDropdown = open && hasQuery;
  const clampedIndex = Math.min(activeIndex, Math.max(results.length - 1, 0));
  const activeResult = results[clampedIndex];
  const activeOptionId = activeResult ? `${listboxId}-option-${activeResult.id}` : undefined;

  const selectClaim = (claimId: string) => {
    setQuery('');
    setOpen(false);
    setActiveIndex(0);
    router.push(`/claims/${claimId}`);
  };

  const clearSearch = () => {
    setQuery('');
    setOpen(false);
    setActiveIndex(0);
    inputRef.current?.focus();
  };

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <input
        ref={inputRef}
        type="search"
        value={query}
        placeholder="Search claim ID or name"
        aria-label="Quick search claims by ID or name"
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={showDropdown ? activeOptionId : undefined}
        autoComplete="off"
        maxLength={80}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
          setOpen(true);
        }}
        onFocus={() => {
          if (query.trim().length > 0) setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            setActiveIndex(Math.min(Math.max(results.length - 1, 0), clampedIndex + 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex(Math.max(0, clampedIndex - 1));
          } else if (event.key === 'Enter' && showDropdown) {
            event.preventDefault();
            if (activeResult) selectClaim(activeResult.id);
          } else if (event.key === 'Escape') {
            setOpen(false);
          }
        }}
        className="min-h-11 w-full rounded-lg border border-input bg-background pr-9 pl-8 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring md:min-h-8"
      />
      {hasQuery ? (
        <button
          type="button"
          aria-label="Clear quick search"
          onClick={clearSearch}
          className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:size-8"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}

      {showDropdown ? (
        <div className="absolute top-full right-0 left-0 z-40 mt-1 rounded-lg border border-border bg-popover p-1 text-popover-foreground">
          {isPending ? (
            <p role="status" className="px-2 py-2 text-sm text-muted-foreground">
              Loading claims...
            </p>
          ) : isError ? (
            <p role="alert" className="px-2 py-2 text-sm text-destructive">
              {getServiceErrorMessage(error)}
            </p>
          ) : results.length === 0 ? (
            <p role="status" className="px-2 py-2 text-sm text-muted-foreground">
              No claims match &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <div
              id={listboxId}
              role="listbox"
              aria-label="Claim search results"
              className="max-h-80 overflow-y-auto"
            >
              {results.map((claim, index) => (
                <div
                  key={claim.id}
                  id={`${listboxId}-option-${claim.id}`}
                  role="option"
                  aria-selected={index === clampedIndex}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => selectClaim(claim.id)}
                  className={cn(
                    'flex min-h-11 cursor-pointer flex-col gap-1 rounded-md px-2 py-2 text-sm outline-none md:min-h-8',
                    index === clampedIndex && 'bg-muted',
                  )}
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium tabular-nums text-foreground">{claim.id}</span>
                    <StatusBadge status={claim.status} />
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {claim.claimantName}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
