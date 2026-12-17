import type { Metadata } from 'next';
import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export const metadata: Metadata = {
  title: 'Page not found',
};

export default function GlobalNotFound() {
  return (
    <section
      aria-labelledby="not-found-heading"
      className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-xl border border-border bg-card px-4 py-8 text-center md:px-6"
    >
      <span
        aria-hidden="true"
        className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground"
      >
        <FileQuestion className="size-6" />
      </span>
      <div className="space-y-1">
        <h1 id="not-found-heading" className="text-xl font-semibold tracking-tight text-foreground">
          Page not found
        </h1>
        <p className="text-sm text-muted-foreground">We could not find that page.</p>
      </div>
      <Link
        href="/queue"
        className={cn(buttonVariants({ variant: 'default' }), 'min-h-11 md:min-h-8')}
      >
        Back to claims queue
      </Link>
    </section>
  );
}
