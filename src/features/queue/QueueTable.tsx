'use client';

import { memo, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  type Row,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FlagBadge } from '@/components/shared/FlagBadge';
import { MoneyText } from '@/components/shared/MoneyText';
import { QueueBadge } from '@/components/shared/QueueBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ageInDays, type SortState } from '@/domain/selectors';
import { priorityScore } from '@/domain/scoring';
import { cn } from '@/lib/cn';
import { formatAgeDays } from '@/lib/format';
import type { ClaimListItem } from '@/services/claimService';
import { CLAIM_TYPE_LABELS } from './queueOptions';

type QueueTableSortField = 'age' | 'amount' | 'priority';

export interface QueueTableProps {
  claims: ClaimListItem[];
  sort: SortState;
  now: Date;
  onSortField: (field: QueueTableSortField) => void;
  selectedIds: ReadonlySet<string>;
  onToggleClaim: (claimId: string) => void;
  onTogglePage: (claimIds: readonly string[]) => void;
}

const columnHelper = createColumnHelper<ClaimListItem>();

function ariaSortValue(
  sort: SortState,
  field: QueueTableSortField,
): 'ascending' | 'descending' | 'none' {
  if (sort.field !== field) return 'none';
  return sort.direction === 'asc' ? 'ascending' : 'descending';
}

function isNumericColumn(columnId: string): boolean {
  return (
    columnId === 'priority' ||
    columnId === 'claimed' ||
    columnId === 'reserve' ||
    columnId === 'age'
  );
}

function sortFieldForColumn(columnId: string): QueueTableSortField | null {
  if (columnId === 'priority') return 'priority';
  if (columnId === 'age') return 'age';
  if (columnId === 'claimed') return 'amount';
  return null;
}

export interface QueueTableRowProps {
  row: Row<ClaimListItem>;
  claimId: string;
  selected: boolean;
  onToggleClaim: (claimId: string) => void;
}

const CHECKBOX_CLASSES =
  'size-4 cursor-pointer rounded border-input accent-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

/** Memoised body row so rows keep their identity while the page slice is unchanged. */
export const QueueTableRow = memo(function QueueTableRow({
  row,
  claimId,
  selected,
  onToggleClaim,
}: QueueTableRowProps) {
  return (
    <TableRow className="focus-within:shadow-[inset_2px_0_0_var(--accent)]">
      <TableCell className="w-px">
        <label className="flex size-8 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            aria-label={`Select claim ${claimId}`}
            checked={selected}
            onChange={() => onToggleClaim(claimId)}
            className={CHECKBOX_CLASSES}
          />
        </label>
      </TableCell>
      {row.getVisibleCells().map((cell) => {
        const columnId = cell.column.id;
        return (
          <TableCell
            key={cell.id}
            className={cn(
              isNumericColumn(columnId) && 'text-right',
              columnId === 'claim' && 'min-w-52',
              columnId === 'flags' && 'min-w-44',
              columnId === 'priority' && 'w-px',
            )}
          >
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </TableCell>
        );
      })}
    </TableRow>
  );
});

/** Table view of the queue for md and up, built on TanStack Table v8 + shadcn Table. */
export function QueueTable({
  claims,
  sort,
  now,
  onSortField,
  selectedIds,
  onToggleClaim,
  onTogglePage,
}: QueueTableProps) {
  const headerCheckboxRef = useRef<HTMLInputElement>(null);
  const pageIds = useMemo(() => claims.map((claim) => claim.id), [claims]);
  const selectedOnPageCount = useMemo(
    () => claims.reduce((count, claim) => count + (selectedIds.has(claim.id) ? 1 : 0), 0),
    [claims, selectedIds],
  );
  const allPageSelected = claims.length > 0 && selectedOnPageCount === claims.length;
  const somePageSelected = selectedOnPageCount > 0 && !allPageSelected;

  useEffect(() => {
    if (headerCheckboxRef.current !== null) {
      headerCheckboxRef.current.indeterminate = somePageSelected;
    }
  }, [somePageSelected]);
  const columns = useMemo(() => {
    const sortIconFor = (field: QueueTableSortField) => {
      if (sort.field !== field) {
        return <ArrowUpDown aria-hidden="true" className="size-3.5 text-muted-foreground" />;
      }
      return sort.direction === 'asc' ? (
        <ArrowUp aria-hidden="true" className="size-3.5" />
      ) : (
        <ArrowDown aria-hidden="true" className="size-3.5" />
      );
    };

    const sortableHeader = (label: string, field: QueueTableSortField) => (
      <button
        type="button"
        onClick={() => onSortField(field)}
        className="inline-flex min-h-11 items-center gap-1 rounded px-1 text-sm font-medium text-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out md:min-h-8"
      >
        {label}
        {sortIconFor(field)}
      </button>
    );

    return [
      columnHelper.accessor('id', {
        id: 'claim',
        header: 'Claim',
        cell: ({ row }) => {
          const claim = row.original;
          return (
            <div className="flex flex-col gap-1 whitespace-normal">
              <Link
                href={`/claims/${claim.id}`}
                data-row-link
                aria-label={`Open claim ${claim.id} for ${claim.claimantName}`}
                className="w-fit rounded text-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out"
              >
                {claim.id}
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">{claim.claimantName}</span>
              </div>
            </div>
          );
        },
      }),
      columnHelper.accessor('type', {
        id: 'type',
        header: 'Type',
        cell: (info) => CLAIM_TYPE_LABELS[info.getValue()],
      }),
      columnHelper.accessor('queue', {
        id: 'queue',
        header: 'Queue',
        cell: (info) => <QueueBadge queue={info.getValue()} />,
      }),
      columnHelper.accessor('status', {
        id: 'status',
        header: 'Status',
        cell: (info) => <StatusBadge status={info.getValue()} />,
      }),
      columnHelper.accessor('flags', {
        id: 'flags',
        header: 'Flags',
        cell: (info) => {
          const flags = info.getValue();
          if (flags.length === 0) {
            return <span className="text-xs text-muted-foreground">None</span>;
          }
          const visibleFlags = flags.slice(0, 2);
          const extraCount = flags.length - visibleFlags.length;
          return (
            <div className="flex flex-wrap items-center gap-1 whitespace-normal">
              {visibleFlags.map((flag) => (
                <FlagBadge key={flag.code} flag={flag} />
              ))}
              {extraCount > 0 ? (
                <span className="text-xs text-muted-foreground">+{extraCount} more</span>
              ) : null}
            </div>
          );
        },
      }),
      columnHelper.accessor((row) => priorityScore(row, now).total, {
        id: 'priority',
        header: () => sortableHeader('Priority', 'priority'),
        cell: (info) => <span className="tabular-nums">{info.getValue()}</span>,
      }),
      columnHelper.accessor('claimedAmount', {
        id: 'claimed',
        header: () => sortableHeader('Claimed', 'amount'),
        cell: (info) => <MoneyText amount={info.getValue()} />,
      }),
      columnHelper.accessor('reserveAmount', {
        id: 'reserve',
        header: 'Reserve',
        cell: (info) => <MoneyText amount={info.getValue()} />,
      }),
      columnHelper.accessor((row) => ageInDays(row.reportedAt, now), {
        id: 'age',
        header: () => sortableHeader('Age', 'age'),
        cell: (info) => <span className="tabular-nums">{formatAgeDays(info.getValue())}</span>,
      }),
    ];
  }, [now, onSortField, sort]);

  const table = useReactTable({
    data: claims,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <Table className="min-w-[900px]">
        <caption className="sr-only">Claims in the review queue</caption>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} className="hover:bg-transparent">
              <TableHead scope="col" className="w-px">
                <label className="flex size-8 items-center justify-center">
                  <input
                    ref={headerCheckboxRef}
                    type="checkbox"
                    aria-label="Select all claims on this page"
                    aria-checked={allPageSelected ? 'true' : somePageSelected ? 'mixed' : 'false'}
                    checked={allPageSelected}
                    onChange={() => onTogglePage(pageIds)}
                    className={CHECKBOX_CLASSES}
                  />
                </label>
              </TableHead>
              {headerGroup.headers.map((header) => {
                const columnId = header.column.id;
                const sortField = sortFieldForColumn(columnId);
                return (
                  <TableHead
                    key={header.id}
                    scope="col"
                    aria-sort={sortField ? ariaSortValue(sort, sortField) : undefined}
                    className={cn(isNumericColumn(columnId) && 'text-right')}
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => {
            const claimId = row.original.id;
            return (
              <QueueTableRow
                key={row.id}
                row={row}
                claimId={claimId}
                selected={selectedIds.has(claimId)}
                onToggleClaim={onToggleClaim}
              />
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
