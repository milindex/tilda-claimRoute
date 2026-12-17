import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

export interface LoadingStateProps {
  rows?: number;
  label?: string;
  className?: string;
}

export function LoadingState({ rows = 6, label = 'Loading claims', className }: LoadingStateProps) {
  const rowCount = Math.max(1, Math.floor(rows));

  return (
    <div role="status" aria-live="polite" className={cn('space-y-3', className)}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="space-y-3">
        {Array.from({ length: rowCount }, (_, index) => (
          <div
            key={index}
            className="flex items-center gap-4 rounded-xl border border-border bg-card px-4 py-3"
          >
            <Skeleton className="size-9 shrink-0 rounded-full motion-reduce:animate-none" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/3 motion-reduce:animate-none" />
              <Skeleton className="h-3 w-1/2 motion-reduce:animate-none" />
            </div>
            <Skeleton className="hidden h-4 w-20 motion-reduce:animate-none sm:block" />
          </div>
        ))}
      </div>
    </div>
  );
}
