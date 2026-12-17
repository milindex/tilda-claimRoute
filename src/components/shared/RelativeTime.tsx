import { formatDate, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

export interface RelativeTimeProps {
  iso: string;
  className?: string;
}

/**
 * SSR-safe date display. Renders the deterministic en-GB date and exposes the full
 * date and time in the native `title` tooltip.
 */
export function RelativeTime({ iso, className }: RelativeTimeProps) {
  return (
    <time dateTime={iso} title={formatDateTime(iso)} className={cn(className)}>
      {formatDate(iso)}
    </time>
  );
}
