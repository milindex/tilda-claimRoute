import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export interface ErrorStateProps {
  message: string;
  title?: string;
  onRetry?: () => void;
  retryHref?: string;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  message,
  title = 'Something went wrong',
  onRetry,
  retryHref,
  retryLabel = 'Retry',
  className,
}: ErrorStateProps) {
  const retryClasses = 'min-h-11 md:min-h-8';

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card px-4 py-10 text-center md:px-6',
        className,
      )}
    >
      <span className="flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle aria-hidden="true" className="size-5" />
      </span>
      <div className="space-y-1">
        <p className="text-base font-semibold text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      {onRetry ? (
        <Button type="button" variant="outline" onClick={onRetry} className={retryClasses}>
          {retryLabel}
        </Button>
      ) : retryHref ? (
        <Link href={retryHref} className={cn(buttonVariants({ variant: 'outline' }), retryClasses)}>
          {retryLabel}
        </Link>
      ) : null}
    </div>
  );
}
