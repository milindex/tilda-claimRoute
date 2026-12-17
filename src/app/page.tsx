import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export const metadata: Metadata = {
  title: 'Claims queue',
};

export default function Home() {
  return (
    <section aria-labelledby="queue-heading" className="space-y-6">
      <div className="space-y-1">
        <h1
          id="queue-heading"
          className="text-[28px] font-semibold leading-tight tracking-[-0.01em] text-foreground"
        >
          Claims queue
        </h1>
        <p className="text-sm text-muted-foreground">Queue workspace is coming next.</p>
      </div>
      <Link
        href="/dashboard"
        className={cn(buttonVariants({ variant: 'outline' }), 'min-h-11 md:min-h-8')}
      >
        Go to dashboard
      </Link>
    </section>
  );
}
