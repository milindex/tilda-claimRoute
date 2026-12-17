'use client';

import { useMemo } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { buildAssistantSummary } from '@/domain/assistant';
import { cn } from '@/lib/cn';
import type { ClaimDetail } from '@/services/claimService';
import { useTypewriter } from './useTypewriter';

export interface AssistantPanelProps {
  claim: ClaimDetail;
  className?: string;
}

/**
 * Simulated, rule-based review assistant (AGENT.md Section 21.8).
 * Sighted users see the summary revealed word by word; screen readers receive the
 * complete text immediately from the visually hidden copy.
 */
export function AssistantPanel({ claim, className }: AssistantPanelProps) {
  const summaryLines = useMemo(
    () =>
      buildAssistantSummary({
        status: claim.status,
        queue: claim.queue,
        claimedAmount: claim.claimedAmount,
        reserveAmount: claim.reserveAmount,
        flags: claim.flags,
        documents: claim.documents,
      }),
    [
      claim.claimedAmount,
      claim.documents,
      claim.flags,
      claim.queue,
      claim.reserveAmount,
      claim.status,
    ],
  );

  const { lines: visibleLines, restart } = useTypewriter(summaryLines, true);

  return (
    <section
      aria-labelledby="assistant-heading"
      className={cn('min-w-0 rounded-xl border border-border bg-card p-4 md:p-6', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="assistant-heading"
          className="flex items-center gap-2 text-xl font-semibold text-foreground"
        >
          <Sparkles aria-hidden="true" className="size-5 shrink-0 text-foreground" />
          Review assistant
        </h2>
        <Button type="button" variant="outline" onClick={restart} className="min-h-11 md:min-h-8">
          <RefreshCw aria-hidden="true" className="size-4" />
          Regenerate
        </Button>
      </div>

      <p className="mt-2 text-sm text-muted-foreground">
        {
          "Rule-based summary built from this claim's flags, routing, and documents. No AI model is called."
        }
      </p>

      <div aria-hidden="true" className="mt-4 space-y-2 text-sm leading-relaxed text-foreground">
        {visibleLines.map((line) => (
          <p key={line.id}>{line.text}</p>
        ))}
      </div>

      <div className="sr-only">
        {summaryLines.map((line) => (
          <p key={line.id}>{line.text}</p>
        ))}
      </div>
    </section>
  );
}
