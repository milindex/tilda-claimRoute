import { SeverityBadge } from '@/components/shared/SeverityBadge';
import type { Flag } from '@/domain/types';
import { cn } from '@/lib/cn';

export interface FlagListProps {
  flags: Flag[];
  className?: string;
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
            <li key={flag.code} className="space-y-1 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge severity={flag.severity} />
                <span className="text-sm font-medium text-foreground">{flag.label}</span>
              </div>
              <p className="text-sm text-muted-foreground">{flag.detail}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
