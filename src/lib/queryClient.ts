import { QueryClient } from '@tanstack/react-query';

/**
 * Creates the TanStack Query client used by the app.
 * staleTime is 30s (AGENT.md Section 21.6); retries are disabled so mock service
 * failures surface immediately as error states with a Retry button.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: false,
      },
    },
  });
}
