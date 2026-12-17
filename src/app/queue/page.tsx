import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/shared/LoadingState';
import { QueueWorkspace } from '@/features/queue/QueueWorkspace';
import { requireSession } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Claims queue',
};

export default async function QueuePage() {
  await requireSession();

  return (
    <Suspense fallback={<LoadingState rows={6} label="Loading claims" />}>
      <QueueWorkspace />
    </Suspense>
  );
}
