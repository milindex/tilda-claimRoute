import { Info } from 'lucide-react';
import { cn } from '@/lib/cn';

export function SimulatedNotice({ className }: { className?: string }) {
  return (
    <div
      role="note"
      className={cn(
        'flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900',
        className,
      )}
    >
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <p>Simulated data for demonstration. No real claims, people, or policies are shown.</p>
    </div>
  );
}
