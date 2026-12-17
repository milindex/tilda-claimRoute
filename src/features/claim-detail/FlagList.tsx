'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { SeverityBadge } from '@/components/shared/SeverityBadge';
import type { Flag } from '@/domain/types';
import { cn } from '@/lib/cn';

export interface FlagListProps {
  flags: Flag[];
  className?: string;
}

function FlagRow({ flag }: { flag: Flag }) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = `flag-detail-${flag.code}`;

  return (
    <li className="py-1 first:pt-0 last:pb-0">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-1 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out md:min-h-0"
      >
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <SeverityBadge severity={flag.severity} />
          <span className="text-sm font-medium text-foreground">{flag.label}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out',
            isOpen && 'rotate-180',
          )}
        />
      </button>
      <div id={panelId} hidden={!isOpen} className="space-y-1 px-1 pt-1 pb-2">
        <code className="inline-block rounded bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
          {flag.code}
        </code>
        <p className="text-sm text-muted-foreground">{flag.detail}</p>
      </div>
    </li>
  );
}

export function FlagList({ flags, className }: FlagListProps) {
  return (
    <section
      aria-labelledby="flags-heading"
      className={cn('min-w-0 rounded-xl border border-border bg-card p-4 md:p-6', className)}
    >
      <h2 id="flags-heading" className="text-xl font-semibold text-foreground">
        Flags
      </h2>
      {flags.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No flags were raised for this claim.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {flags.map((flag) => (
            <FlagRow key={flag.code} flag={flag} />
          ))}
        </ul>
      )}
    </section>
  );
}
