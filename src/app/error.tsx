'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/components/shared/ErrorState';

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log only the opaque digest, never error details or user data.
    if (error.digest) {
      console.error('Route error digest:', error.digest);
    }
  }, [error]);

  return (
    <div className="mx-auto max-w-xl py-6">
      <ErrorState
        title="Unexpected error"
        message="Something went wrong. Please try again."
        onRetry={() => reset()}
      />
    </div>
  );
}
