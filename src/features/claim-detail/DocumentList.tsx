import { AlertTriangle } from 'lucide-react';
import { DOCUMENT_TYPE_LABELS } from '@/domain/constants';
import type { Document } from '@/domain/types';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';

export interface DocumentListProps {
  documents: Document[];
  incidentDate: string;
  className?: string;
}

export function DocumentList({ documents, incidentDate, className }: DocumentListProps) {
  return (
    <section
      aria-labelledby="documents-heading"
      className={cn('min-w-0 rounded-xl border border-border bg-card p-4 md:p-6', className)}
    >
      <h2 id="documents-heading" className="text-xl font-semibold text-foreground">
        Documents
      </h2>
      {documents.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No documents attached.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {documents.map((document) => {
            const dateMismatch =
              document.extractedIncidentDate !== null &&
              document.extractedIncidentDate !== incidentDate;

            return (
              <li key={document.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium text-foreground">
                      {document.label}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {DOCUMENT_TYPE_LABELS[document.type]}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Added <time dateTime={document.addedAt}>{formatDate(document.addedAt)}</time>
                  </p>
                </div>
                {dateMismatch && document.extractedIncidentDate !== null ? (
                  <p className="flex items-start gap-1.5 text-sm font-medium text-destructive">
                    <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    <span>
                      Extracted incident date: {formatDate(document.extractedIncidentDate)} (differs
                      from claim).
                    </span>
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
