'use client';

import { Button } from '@/components/ui/button';
import type { Page } from '@/domain/paginate';
import { cn } from '@/lib/cn';
import type { ClaimListItem } from '@/services/claimService';

export interface PaginationProps {
  pageData: Page<ClaimListItem>;
  onPageChange: (page: number) => void;
  className?: string;
}

type PageItem = number | 'ellipsis';

function getPageItems(page: number, pageCount: number): PageItem[] {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, pageCount, page - 1, page, page + 1]);
  const sorted = [...pages]
    .filter((value) => value >= 1 && value <= pageCount)
    .sort((a, b) => a - b);
  const result: PageItem[] = [];
  let previous = 0;

  for (const value of sorted) {
    if (value - previous > 1) {
      result.push('ellipsis');
    }
    result.push(value);
    previous = value;
  }

  return result;
}

const PAGE_BUTTON_CLASSES = 'min-h-11 min-w-11 tabular-nums md:min-h-8 md:min-w-8';

/** Pagination controls for the queue (AGENT.md Section 21.5). */
export function Pagination({ pageData, onPageChange, className }: PaginationProps) {
  const { page, pageCount, from, to, total } = pageData;
  const pageItems = getPageItems(page, pageCount);
  const atStart = page <= 1;
  const atEnd = page >= pageCount;

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <p aria-live="polite" className="text-sm tabular-nums text-muted-foreground">
        Showing {from} to {to} of {total} claims
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Previous page"
          disabled={atStart}
          onClick={() => {
            if (!atStart) onPageChange(page - 1);
          }}
          className="min-h-11 md:min-h-8"
        >
          Previous
        </Button>

        <div className="flex flex-wrap items-center gap-1">
          {pageItems.map((item, index) =>
            item === 'ellipsis' ? (
              <span
                key={`ellipsis-${index}`}
                aria-hidden="true"
                className="px-1 text-sm text-muted-foreground"
              >
                &hellip;
              </span>
            ) : (
              <Button
                key={item}
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Page ${item}`}
                aria-current={item === page ? 'page' : undefined}
                onClick={() => {
                  if (item !== page) onPageChange(item);
                }}
                className={cn(
                  PAGE_BUTTON_CLASSES,
                  item === page && 'border-foreground bg-muted font-semibold text-foreground',
                )}
              >
                {item}
              </Button>
            ),
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Next page"
          disabled={atEnd}
          onClick={() => {
            if (!atEnd) onPageChange(page + 1);
          }}
          className="min-h-11 md:min-h-8"
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
