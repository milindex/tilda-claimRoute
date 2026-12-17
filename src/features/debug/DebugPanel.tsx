'use client';

import { useState, useSyncExternalStore } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Copy, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/cn';
import { telemetry, type TelemetryEvent } from '@/services/telemetry';

const subscribeToLocation = () => () => undefined;

function isDebugEnabled(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('debug') === '1';
}

function debugEnabledOnServer(): boolean {
  return false;
}

function formatTime(iso: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '—';
  return `${new Date(time).toISOString().slice(11, 19)} UTC`;
}

function formatDuration(durationMs: number): string {
  if (!Number.isFinite(durationMs)) return '—';
  return `${Math.round(durationMs)} ms`;
}

type CopyState =
  { kind: 'idle' } | { kind: 'copied' } | { kind: 'manual'; json: string; message: string };

function StatusCell({ status }: { status: TelemetryEvent['status'] }) {
  const isError = status === 'error';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 font-medium',
        isError ? 'text-danger' : 'text-foreground',
      )}
    >
      {isError ? (
        <AlertTriangle aria-hidden="true" className="size-3" />
      ) : (
        <CheckCircle2 aria-hidden="true" className="size-3" />
      )}
      {status}
    </span>
  );
}

export function DebugPanel() {
  const debugEnabled = useSyncExternalStore(
    subscribeToLocation,
    isDebugEnabled,
    debugEnabledOnServer,
  );
  const events = useSyncExternalStore(telemetry.subscribe, telemetry.list, telemetry.list);
  const [open, setOpen] = useState(false);
  const [copyState, setCopyState] = useState<CopyState>({ kind: 'idle' });

  if (!debugEnabled) return null;

  const newestFirst = [...events].reverse();

  function handleClear() {
    telemetry.clear();
    setCopyState({ kind: 'idle' });
  }

  async function handleCopyJson() {
    const json = JSON.stringify(events, null, 2);
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(json);
      setCopyState({ kind: 'copied' });
    } catch {
      setCopyState({
        kind: 'manual',
        json,
        message: 'Clipboard unavailable. Select and copy the JSON below.',
      });
    }
  }

  return (
    <div className="fixed bottom-4 left-4 z-50 flex max-w-[calc(100vw-2rem)] flex-col items-start gap-2">
      <section
        id="debug-panel-body"
        aria-labelledby="debug-panel-heading"
        hidden={!open}
        className="flex max-h-[70vh] w-[min(48rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-border bg-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
          <div className="flex flex-col">
            <h2 id="debug-panel-heading" className="text-sm font-semibold text-foreground">
              Debug panel
            </h2>
            <p className="text-xs text-muted-foreground">
              Last {events.length} of up to 20 service calls, newest first
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClear}
              className="min-h-11 md:min-h-8"
            >
              <Trash2 aria-hidden="true" className="size-4" />
              Clear
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void handleCopyJson();
              }}
              className="min-h-11 md:min-h-8"
            >
              <Copy aria-hidden="true" className="size-4" />
              Copy JSON
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          {newestFirst.length === 0 ? (
            <p className="px-3 py-4 text-xs text-muted-foreground">
              No service calls recorded yet.
            </p>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">
                Recent ClaimService calls, newest first (times in UTC)
              </caption>
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th scope="col" className="px-3 py-1.5 font-medium">
                    Time
                  </th>
                  <th scope="col" className="px-3 py-1.5 font-medium">
                    Method
                  </th>
                  <th scope="col" className="px-3 py-1.5 text-right font-medium">
                    Duration
                  </th>
                  <th scope="col" className="px-3 py-1.5 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-3 py-1.5 font-medium">
                    Error
                  </th>
                  <th scope="col" className="px-3 py-1.5 font-medium">
                    Claim
                  </th>
                  <th scope="col" className="px-3 py-1.5 text-right font-medium">
                    Version
                  </th>
                </tr>
              </thead>
              <tbody>
                {newestFirst.map((event) => (
                  <tr key={event.id} className="border-b border-border last:border-b-0">
                    <td className="whitespace-nowrap px-3 py-1.5 tabular-nums text-muted-foreground">
                      {formatTime(event.startedAt)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium text-foreground">
                      {event.method}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-foreground">
                      {formatDuration(event.durationMs)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5">
                      <StatusCell status={event.status} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-foreground">
                      {event.errorCode ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-foreground">
                      {event.claimId ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-foreground">
                      {event.version ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {copyState.kind !== 'idle' ? (
          <div className="space-y-2 border-t border-border px-3 py-2">
            <p role="status" aria-live="polite" className="text-xs text-muted-foreground">
              {copyState.kind === 'copied' ? 'Copied JSON to clipboard.' : copyState.message}
            </p>
            {copyState.kind === 'manual' ? (
              <Textarea
                readOnly
                aria-label="Telemetry JSON"
                value={copyState.json}
                rows={6}
                className="font-mono text-xs"
              />
            ) : null}
          </div>
        ) : null}
      </section>

      <Button
        type="button"
        variant="outline"
        aria-expanded={open}
        aria-controls="debug-panel-body"
        onClick={() => setOpen((value) => !value)}
        className="min-h-11 bg-card md:min-h-8"
      >
        {open ? (
          <ChevronDown aria-hidden="true" className="size-4" />
        ) : (
          <ChevronUp aria-hidden="true" className="size-4" />
        )}
        Debug panel
      </Button>
    </div>
  );
}
