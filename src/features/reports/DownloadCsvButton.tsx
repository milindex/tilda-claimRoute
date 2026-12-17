'use client';

import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toCsv, type CsvCell } from '@/domain/csv';
import type { Report } from '@/domain/reports';
import { cn } from '@/lib/cn';

const DECISIONS_CSV_HEADER: CsvCell[] = [
  'Date',
  'Approved',
  'Denied',
  'Rerouted',
  'Info requested',
];

function decisionTableRows(report: Report): CsvCell[][] {
  return [
    DECISIONS_CSV_HEADER,
    ...report.decisionsPerDay.map((day) => [
      day.date,
      day.approved,
      day.denied,
      day.rerouted,
      day.infoRequested,
    ]),
  ];
}

/** Report date is the last (UTC) day in the decisions window; fall back to today's UTC date. */
function reportDate(report: Report): string {
  const lastDay = report.decisionsPerDay[report.decisionsPerDay.length - 1];
  if (lastDay) return lastDay.date;
  return new Date().toISOString().slice(0, 10);
}

export interface DownloadCsvButtonProps {
  report: Report;
  className?: string;
}

export function DownloadCsvButton({ report, className }: DownloadCsvButtonProps) {
  function handleDownload() {
    const csv = toCsv(decisionTableRows(report));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    if (typeof URL.createObjectURL !== 'function') return;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `claimroute-decisions-${reportDate(report)}.csv`;
    link.style.display = 'none';
    document.body.appendChild(link);
    try {
      link.click();
    } finally {
      link.remove();
      URL.revokeObjectURL(url);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={handleDownload}
      className={cn('min-h-11 md:min-h-8', className)}
    >
      <Download aria-hidden="true" className="size-4" />
      Download CSV
    </Button>
  );
}
