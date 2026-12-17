'use client';

import { useEffect, useState } from 'react';
import { formatDateTime } from '@/lib/format';

/**
 * Live footer clock and environment metadata. Renders a neutral placeholder on the server and
 * during hydration, then updates on the client so server/client markup always matches.
 */
export function FooterMeta() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const update = () => setNow(new Date());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="inline-block size-2 shrink-0 rounded-full bg-[var(--success-text)]"
        />
        <span className="text-muted-foreground">Status:</span>
        <span className="font-medium text-[var(--success-text)]">Operational</span>
      </span>
      <span aria-hidden="true" className="text-border">
        |
      </span>
      <span>
        <span className="text-muted-foreground">Current time:</span>{' '}
        {now ? (
          <time dateTime={now.toISOString()}>{formatDateTime(now.toISOString())} UTC</time>
        ) : (
          <span>—</span>
        )}
      </span>
    </div>
  );
}
