import { priorityScore } from '@/domain/scoring';
import type { Claim } from '@/domain/types';
import { cn } from '@/lib/cn';

export interface PriorityScoreProps {
  claim: Pick<Claim, 'flags' | 'reportedAt'>;
  now?: Date;
  className?: string;
}

/** Priority score and breakdown for the claim detail view (AGENT.md Section 21.7). */
export function PriorityScore({ claim, now, className }: PriorityScoreProps) {
  const score = priorityScore(claim, now ?? new Date());

  return (
    <section
      aria-labelledby="priority-heading"
      className={cn('min-w-0 rounded-xl border border-border bg-card p-4 md:p-6', className)}
    >
      <h2 id="priority-heading" className="text-xl font-semibold text-foreground">
        Priority
      </h2>
      <p className="mt-4 text-[28px] font-semibold leading-tight tracking-[-0.01em] tabular-nums text-foreground">
        {score.total}
      </p>
      <p className="mt-1 text-sm tabular-nums text-muted-foreground">
        Flags {score.flagPoints} · Age {score.ageDays} days ({score.agePoints} points)
      </p>
    </section>
  );
}
