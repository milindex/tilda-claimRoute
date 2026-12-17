import { QUEUE_LABELS } from '@/domain/constants';
import type { Queue } from '@/domain/types';
import { cn } from '@/lib/cn';

export interface RoutingReasonsProps {
  queue: Queue;
  reasons: string[];
  className?: string;
}

export function RoutingReasons({ queue, reasons, className }: RoutingReasonsProps) {
  return (
    <section
      aria-labelledby="routing-heading"
      className={cn('min-w-0 rounded-xl border border-border bg-card p-4 md:p-6', className)}
    >
      <h2 id="routing-heading" className="text-xl font-semibold text-foreground">
        Routing
      </h2>
      <p className="mt-4 text-sm text-foreground">
        Current queue: <span className="font-medium">{QUEUE_LABELS[queue]}</span>
      </p>
      {reasons.length > 0 ? (
        <ol className="mt-3 list-decimal space-y-1.5 pl-6 text-sm text-foreground">
          {reasons.map((reason, index) => (
            <li key={`${index}-${reason}`}>{reason}</li>
          ))}
        </ol>
      ) : null}
      <p className="mt-3 text-sm text-muted-foreground">
        Why this queue: rule-based routing, not a decision.
      </p>
    </section>
  );
}
