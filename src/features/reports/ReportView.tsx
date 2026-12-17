'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ErrorState } from '@/components/shared/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { DENIAL_REASON_LABELS, QUEUE_LABELS, STATUS_LABELS } from '@/domain/constants';
import { buildReport, type Report } from '@/domain/reports';
import { CLAIM_STATUSES, DENIAL_REASONS, QUEUES } from '@/domain/types';
import { cn } from '@/lib/cn';
import { formatDate, getServiceErrorMessage } from '@/lib/format';
import { claimService } from '@/services/claimService';
import { DownloadCsvButton } from './DownloadCsvButton';

const PANEL_CLASSES = 'rounded-xl border border-border bg-card p-4 md:p-6';

function ReportHeader() {
  return (
    <header className="space-y-1">
      <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.01em] text-foreground">
        Reports
      </h1>
      <p className="text-sm text-muted-foreground">
        Queue load, status mix, and recent decision activity for the simulated claims.
      </p>
    </header>
  );
}

function formatPercent(value: number | null): string {
  return value === null ? 'None' : `${value.toFixed(1)}%`;
}

function formatMedianHours(value: number | null): string {
  if (value === null) return 'None';
  return `${(Math.round(value * 10) / 10).toFixed(1)} h`;
}

function SummaryLine({ report }: { report: Report }) {
  const items = [
    { label: 'Approval rate', value: formatPercent(report.approvalRatePercent) },
    {
      label: 'Median hours to first decision',
      value: formatMedianHours(report.medianHoursToFirstDecision),
    },
  ];

  return (
    <section aria-label="Report summary">
      <dl className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card">
        {items.map((item, index) => (
          <div
            key={item.label}
            className={cn(
              'flex flex-col gap-1 px-4 py-4 md:px-6',
              index === 1 && 'border-l border-border',
            )}
          >
            <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
            <dd className="text-[28px] font-semibold leading-tight tracking-[-0.01em] tabular-nums text-foreground">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function QueueLoadPanel({ report }: { report: Report }) {
  const largest = Math.max(0, ...QUEUES.map((queue) => report.byQueue[queue]));

  return (
    <section aria-labelledby="report-queue-heading" className={PANEL_CLASSES}>
      <h2 id="report-queue-heading" className="text-base font-semibold text-foreground">
        Queue load
      </h2>
      <Table className="mt-3">
        <TableCaption className="sr-only">Claim counts and relative load by queue</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Queue</TableHead>
            <TableHead scope="col" className="text-right">
              Claims
            </TableHead>
            <TableHead scope="col" className="w-1/2">
              <span className="sr-only">Relative load</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {QUEUES.map((queue) => {
            const count = report.byQueue[queue];
            const percentage = largest > 0 ? (count / largest) * 100 : 0;
            return (
              <TableRow key={queue}>
                <TableHead scope="row" className="font-normal text-foreground">
                  {QUEUE_LABELS[queue]}
                </TableHead>
                <TableCell className="text-right font-medium tabular-nums text-foreground">
                  {count}
                </TableCell>
                <TableCell>
                  <div
                    aria-hidden="true"
                    className="h-2 w-full min-w-24 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full rounded-full bg-brand motion-safe:transition-[width] motion-safe:duration-150 motion-safe:ease-out"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}

function StatusPanel({ report }: { report: Report }) {
  return (
    <section aria-labelledby="report-status-heading" className={PANEL_CLASSES}>
      <h2 id="report-status-heading" className="text-base font-semibold text-foreground">
        Status
      </h2>
      <Table className="mt-3">
        <TableCaption className="sr-only">Claim counts by status</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Status</TableHead>
            <TableHead scope="col" className="text-right">
              Claims
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {CLAIM_STATUSES.map((status) => (
            <TableRow key={status}>
              <TableHead scope="row" className="font-normal text-foreground">
                {STATUS_LABELS[status]}
              </TableHead>
              <TableCell className="text-right font-medium tabular-nums text-foreground">
                {report.byStatus[status]}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

function DecisionsPanel({ report }: { report: Report }) {
  return (
    <section aria-labelledby="report-decisions-heading" className={PANEL_CLASSES}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id="report-decisions-heading" className="text-base font-semibold text-foreground">
            Decisions, last 14 days
          </h2>
          <p className="text-xs text-muted-foreground">Oldest first, grouped by UTC date</p>
        </div>
        <DownloadCsvButton report={report} />
      </div>
      <Table className="mt-3">
        <TableCaption className="sr-only">
          Decision counts per day for the last 14 days
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Date</TableHead>
            <TableHead scope="col" className="text-right">
              Approved
            </TableHead>
            <TableHead scope="col" className="text-right">
              Denied
            </TableHead>
            <TableHead scope="col" className="text-right">
              Rerouted
            </TableHead>
            <TableHead scope="col" className="text-right">
              Info requested
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {report.decisionsPerDay.map((day) => (
            <TableRow key={day.date}>
              <TableHead scope="row" className="font-normal text-foreground">
                <time dateTime={day.date}>{formatDate(`${day.date}T00:00:00.000Z`)}</time>
              </TableHead>
              <TableCell className="text-right tabular-nums">{day.approved}</TableCell>
              <TableCell className="text-right tabular-nums">{day.denied}</TableCell>
              <TableCell className="text-right tabular-nums">{day.rerouted}</TableCell>
              <TableCell className="text-right tabular-nums">{day.infoRequested}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

function DenialReasonsPanel({ report }: { report: Report }) {
  return (
    <section aria-labelledby="report-denial-heading" className={PANEL_CLASSES}>
      <h2 id="report-denial-heading" className="text-base font-semibold text-foreground">
        Denial reasons
      </h2>
      <dl className="mt-3 divide-y divide-border">
        {DENIAL_REASONS.map((reason) => (
          <div key={reason} className="flex items-center justify-between gap-4 py-2 text-sm">
            <dt className="text-foreground">{DENIAL_REASON_LABELS[reason]}</dt>
            <dd className="font-medium tabular-nums text-foreground">
              {report.denialReasons[reason]}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ReportLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading report</span>
      <div aria-hidden="true" className="space-y-6">
        <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card">
          {[0, 1].map((item) => (
            <div
              key={item}
              className={cn('space-y-2 px-4 py-4 md:px-6', item === 1 && 'border-l border-border')}
            >
              <Skeleton className="h-3 w-24 motion-reduce:animate-none" />
              <Skeleton className="h-8 w-28 motion-reduce:animate-none" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((panel) => (
            <div
              key={panel}
              className="space-y-4 rounded-xl border border-border bg-card p-4 md:p-6"
            >
              <Skeleton className="h-4 w-32 motion-reduce:animate-none" />
              <div className="space-y-3">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="flex items-center justify-between gap-4">
                    <Skeleton className="h-4 w-32 motion-reduce:animate-none" />
                    <Skeleton className="h-4 w-10 motion-reduce:animate-none" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-4 rounded-xl border border-border bg-card p-4 md:p-6">
          <Skeleton className="h-4 w-44 motion-reduce:animate-none" />
          <div className="space-y-3">
            {[0, 1, 2, 3, 4].map((row) => (
              <Skeleton key={row} className="h-4 w-full motion-reduce:animate-none" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReportView() {
  const claimsQuery = useQuery({
    queryKey: ['claims'],
    queryFn: () => claimService.listClaims(),
    staleTime: 30_000,
  });
  const auditQuery = useQuery({
    queryKey: ['audit'],
    queryFn: () => claimService.listAudit(),
    staleTime: 30_000,
  });

  const now = useMemo(() => new Date(), []);
  const claims = claimsQuery.data;
  const audit = auditQuery.data;
  const report = useMemo(
    () => (claims && audit ? buildReport(claims, audit, now) : null),
    [claims, audit, now],
  );

  const isPending = claimsQuery.isPending || auditQuery.isPending;
  const isError = claimsQuery.isError || auditQuery.isError;
  const error = claimsQuery.error ?? auditQuery.error;

  const handleRetry = () => {
    void claimsQuery.refetch();
    void auditQuery.refetch();
  };

  return (
    <div className="space-y-6">
      <ReportHeader />

      {isPending ? (
        <ReportLoading />
      ) : isError ? (
        <ErrorState
          title="Could not load reports"
          message={getServiceErrorMessage(error)}
          onRetry={handleRetry}
        />
      ) : report ? (
        <>
          <SummaryLine report={report} />
          <div className="grid gap-4 md:grid-cols-2">
            <QueueLoadPanel report={report} />
            <StatusPanel report={report} />
          </div>
          <DecisionsPanel report={report} />
          <DenialReasonsPanel report={report} />
        </>
      ) : null}
    </div>
  );
}
