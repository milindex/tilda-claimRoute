import { Info } from 'lucide-react';
import { cn } from '@/lib/cn';

export function SimulatedNotice({ className }: { className?: string }) {
  return (
    <div
      role="note"
      className={cn(
        'flex items-start gap-2 rounded-lg border border-warning-text/20 bg-warning-bg px-3 py-2 text-sm text-warning-text',
        className,
      )}
    >
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <p>Simulated data for demonstration. No real claims, people, or policies are shown.</p>
    </div>
  );
}
