import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueueWorkspace } from '@/features/queue/QueueWorkspace';
import { createQueryClient } from '@/lib/queryClient';
import { resetStore } from '@/services/serviceStore';
import { installBasePolyfills, stubMatchMedia } from '../helpers/dom';
import { createQueryWrapper } from '../helpers/query';
import { enableFastMockServiceEnv } from '../helpers/serviceEnv';

const navState = vi.hoisted(() => {
  let query = '';
  const listeners = new Set<() => void>();
  const replaceCalls: { url: string; options?: unknown }[] = [];
  return {
    getQuery: () => query,
    setQuery: (next: string) => {
      query = next;
      for (const listener of [...listeners]) {
        listener();
      }
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    recordReplace: (url: string, options?: unknown) => {
      replaceCalls.push({ url, options });
    },
    getReplaceCalls: () => replaceCalls,
    clearListeners: () => {
      listeners.clear();
    },
    reset: () => {
      query = '';
      replaceCalls.length = 0;
    },
  };
});

vi.mock('next/navigation', async () => {
  const React = await import('react');
  const router = {
    replace: (url: string, options?: unknown) => {
      navState.recordReplace(url, options);
      const queryIndex = url.indexOf('?');
      navState.setQuery(queryIndex === -1 ? '' : url.slice(queryIndex + 1));
    },
    push: () => undefined,
    prefetch: () => undefined,
    back: () => undefined,
    forward: () => undefined,
    refresh: () => undefined,
  };
  return {
    useSearchParams: () => {
      const query = React.useSyncExternalStore(navState.subscribe, navState.getQuery, () => '');
      return new URLSearchParams(query);
    },
    usePathname: () => '/queue',
    useRouter: () => router,
  };
});

let restoreEnv: () => void = () => undefined;
let restoreMedia: () => void = () => undefined;

beforeEach(() => {
  installBasePolyfills();
  restoreMedia = stubMatchMedia((query) => query.includes('min-width: 768px'));
  restoreEnv = enableFastMockServiceEnv();
  navState.clearListeners();
  navState.reset();
  resetStore();
});

afterEach(() => {
  cleanup();
  restoreMedia();
  restoreEnv();
  vi.restoreAllMocks();
});

function renderWorkspace() {
  const client = createQueryClient();
  const Wrapper = createQueryWrapper(client);
  return render(
    <Wrapper>
      <QueueWorkspace />
    </Wrapper>,
  );
}

function rowLinks(): NodeListOf<HTMLAnchorElement> {
  return document.querySelectorAll<HTMLAnchorElement>('a[data-row-link]');
}

describe('QueueWorkspace integration (AGENT.md Section 15 / 21.5 / 21.6 / 21.13)', () => {
  it('loads the first page with summary and 25 rows, filters by search, and clears the search', async () => {
    const user = userEvent.setup();
    renderWorkspace();

    await screen.findByText('Showing 1 to 25 of 120 claims', undefined, { timeout: 3000 });
    expect(screen.getByRole('heading', { level: 1, name: 'Claims queue' })).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'Queue summary' });
    expect(within(summary).getByText('Open claims')).toBeInTheDocument();
    expect(within(summary).getByText('Open reserve')).toBeInTheDocument();
    expect(within(summary).getByText('Investigation review')).toBeInTheDocument();
    expect(within(summary).getByText('Oldest open')).toBeInTheDocument();
    expect(rowLinks()).toHaveLength(25);
    expect(navState.getQuery()).toBe('');

    const search = screen.getByLabelText('Search claims');
    await user.type(search, 'CLM-2026-0002');

    await screen.findByText('Showing 1 to 1 of 1 claims', undefined, { timeout: 3000 });
    await waitFor(() => expect(navState.getQuery()).toBe('q=CLM-2026-0002'), {
      timeout: 3000,
    });
    expect(rowLinks()).toHaveLength(1);
    expect(
      screen.getByRole('link', { name: 'Open claim CLM-2026-0002 for Priya Raman' }),
    ).toHaveAttribute('href', '/claims/CLM-2026-0002');
    expect(screen.queryByRole('link', { name: /CLM-2026-0001/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear search' }));

    await screen.findByText('Showing 1 to 25 of 120 claims', undefined, { timeout: 3000 });
    expect(search).toHaveValue('');
    await waitFor(() => expect(navState.getQuery()).toBe(''));
    expect(rowLinks()).toHaveLength(25);
  });

  it('navigates pages through the URL and resets to page 1 when a search is applied', async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await screen.findByText('Showing 1 to 25 of 120 claims', undefined, { timeout: 3000 });

    await user.click(screen.getByRole('button', { name: 'Next page' }));

    await screen.findByText('Showing 26 to 50 of 120 claims', undefined, { timeout: 3000 });
    await waitFor(() => expect(navState.getQuery()).toBe('page=2'));
    expect(rowLinks()).toHaveLength(25);
    expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');

    const search = screen.getByLabelText('Search claims');
    await user.type(search, '0002');

    await screen.findByText('Showing 1 to 1 of 1 claims', undefined, { timeout: 3000 });
    await waitFor(() => expect(navState.getQuery()).toBe('q=0002'), { timeout: 3000 });
    expect(navState.getQuery()).not.toContain('page=');
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Open claim CLM-2026-0002/ })).toBeInTheDocument();
  });

  it('shows the filtered empty state and clears all filters from it', async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await screen.findByText('Showing 1 to 25 of 120 claims', undefined, { timeout: 3000 });

    const search = screen.getByLabelText('Search claims');
    await user.type(search, 'zzzz-no-such-claim');

    await screen.findByText('No claims match these filters.', undefined, { timeout: 3000 });
    expect(screen.queryAllByRole('link', { name: /Open claim/ })).toHaveLength(0);

    const statusRegion = screen.getByRole('status');
    const clearButton = within(statusRegion).getByRole('button', { name: 'Clear filters' });
    await user.click(clearButton);

    await screen.findByText('Showing 1 to 25 of 120 claims', undefined, { timeout: 3000 });
    expect(search).toHaveValue('');
    await waitFor(() => expect(navState.getQuery()).toBe(''));
    expect(rowLinks()).toHaveLength(25);
  });
});
