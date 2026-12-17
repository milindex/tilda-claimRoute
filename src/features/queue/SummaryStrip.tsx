import { Skeleton } from '@/components/ui/skeleton';
import type { QueueSummary } from '@/domain/selectors';
import { formatAgeDays, formatMoney } from '@/lib/format';
import { cn } from '@/lib/cn';

export interface SummaryStripProps {
  summary: QueueSummary | null;
  isLoading?: boolean;
  className?: string;
}

const TILE_CLASSES = 'flex flex-col gap-1 px-4 py-4 md:px-6';

function tileBorderClasses(index: number): string {
  return cn(
    index % 2 === 1 && 'border-l border-border',
    index >= 2 && 'border-t border-border md:border-t-0',
    index === 2 && 'md:border-l md:border-border',
  );
}

/** Single summary line of four totals (AGENT.md Section 21.3). */
export function SummaryStrip({ summary, isLoading = false, className }: SummaryStripProps) {
  if (isLoading) {
    return (
      <section aria-label="Queue summary" className={className}>
        <div
          role="status"
          className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card md:grid-cols-4"
        >
          <span className="sr-only">Loading summary</span>
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              aria-hidden="true"
              className={cn(TILE_CLASSES, tileBorderClasses(index))}
            >
              <Skeleton className="h-3 w-24 motion-reduce:animate-none" />
              <Skeleton className="h-8 w-28 motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!summary) {
    return null;
  }

  const openClaims =
    summary.byStatus.OPEN + summary.byStatus.IN_REVIEW + summary.byStatus.INFO_REQUESTED;

  const items = [
    { label: 'Open claims', value: openClaims.toString() },
    { label: 'Open reserve', value: formatMoney(summary.openReserve) },
    { label: 'Investigation review', value: summary.byQueue.INVESTIGATE.toString() },
    {
      label: 'Oldest open',
      value:
        summary.oldestOpenAgeDays === null ? 'None' : formatAgeDays(summary.oldestOpenAgeDays),
    },
  ];

  return (
    <section aria-label="Queue summary" className={className}>
      <dl className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card md:grid-cols-4">
        {items.map((item, index) => (
          <div key={item.label} className={cn(TILE_CLASSES, tileBorderClasses(index))}>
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
