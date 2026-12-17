'use client';

import { Button } from '@/components/ui/button';

export interface BulkActionsBarProps {
  selectedCount: number;
  resultMessage: string | null;
  onReroute: () => void;
  onAddNote: () => void;
  onClearSelection: () => void;
}

/**
 * Bulk actions bar shown when claims are selected, plus the result live region.
 * The live region is rendered only when there is a result so the empty-state status
 * region remains the only `role="status"` element on a fresh queue page.
 */
export function BulkActionsBar({
  selectedCount,
  resultMessage,
  onReroute,
  onAddNote,
  onClearSelection,
}: BulkActionsBarProps) {
  if (selectedCount === 0 && resultMessage === null) {
    return null;
  }

  return (
    <div className="space-y-3">
      {selectedCount > 0 ? (
        <section
          aria-label="Bulk actions"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2"
        >
          <p className="text-sm font-medium text-foreground">{selectedCount} selected</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onReroute}
              className="min-h-11 md:min-h-8"
            >
              Reroute
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onAddNote}
              className="min-h-11 md:min-h-8"
            >
              Add note
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onClearSelection}
              className="min-h-11 md:min-h-8"
            >
              Clear selection
            </Button>
          </div>
        </section>
      ) : null}

      {resultMessage !== null ? (
        <p
          role="status"
          className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-foreground"
        >
          {resultMessage}
        </p>
      ) : null}
    </div>
  );
}
