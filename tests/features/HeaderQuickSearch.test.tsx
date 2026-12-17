import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeaderQuickSearch } from '@/components/shared/HeaderQuickSearch';
import { createQueryClient } from '@/lib/queryClient';
import { resetStore } from '@/services/serviceStore';
import { installBasePolyfills } from '../helpers/dom';
import { createQueryWrapper } from '../helpers/query';
import { enableFastMockServiceEnv } from '../helpers/serviceEnv';

const navState = vi.hoisted(() => {
  let pathname = '/queue';
  const pushes: string[] = [];
  return {
    getPathname: () => pathname,
    setPathname: (next: string) => {
      pathname = next;
    },
    push: (url: string) => {
      pushes.push(url);
    },
    getPushes: () => pushes,
    reset: () => {
      pathname = '/queue';
      pushes.length = 0;
    },
  };
});

vi.mock('next/navigation', () => ({
  usePathname: () => navState.getPathname(),
  useRouter: () => ({
    push: (url: string) => navState.push(url),
    replace: () => undefined,
    prefetch: () => undefined,
  }),
}));

let restoreEnv: () => void = () => undefined;

beforeEach(() => {
  installBasePolyfills();
  restoreEnv = enableFastMockServiceEnv();
  navState.reset();
  resetStore();
});

afterEach(() => {
  cleanup();
  restoreEnv();
  vi.restoreAllMocks();
});

function renderSearch() {
  const client = createQueryClient();
  const Wrapper = createQueryWrapper(client);
  return render(
    <Wrapper>
      <HeaderQuickSearch />
    </Wrapper>,
  );
}

describe('HeaderQuickSearch', () => {
  it('finds claims by claim ID, claimant name, and a combination of both', async () => {
    const user = userEvent.setup();
    renderSearch();
    const input = screen.getByRole('combobox', { name: 'Quick search claims by ID or name' });

    await user.type(input, '0002');
    const byIdList = await screen.findByRole('listbox', { name: 'Claim search results' });
    expect(within(byIdList).getByText('CLM-2026-0002')).toBeInTheDocument();
    expect(within(byIdList).getByText('Priya Raman')).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, 'Priya');
    const byNameList = await screen.findByRole('listbox', { name: 'Claim search results' });
    expect(within(byNameList).getByText('CLM-2026-0002')).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, 'priya 0002');
    const combinedList = await screen.findByRole('listbox', { name: 'Claim search results' });
    expect(within(combinedList).getByText('CLM-2026-0002')).toBeInTheDocument();
  });

  it('navigates on click and supports arrow keys with Enter', async () => {
    const user = userEvent.setup();
    renderSearch();
    const input = screen.getByRole('combobox', { name: 'Quick search claims by ID or name' });

    await user.type(input, 'Grace');
    const list = await screen.findByRole('listbox', { name: 'Claim search results' });
    await user.click(within(list).getByText('CLM-2026-0008'));
    expect(navState.getPushes()).toEqual(['/claims/CLM-2026-0008']);

    await user.type(input, 'CLM-2026-000');
    await screen.findByRole('listbox', { name: 'Claim search results' });
    await user.keyboard('{ArrowDown}{Enter}');
    expect(navState.getPushes()).toEqual(['/claims/CLM-2026-0008', '/claims/CLM-2026-0002']);
  });

  it('shows a no-results message, closes on Escape, and hides on the login page', async () => {
    const user = userEvent.setup();
    const { unmount } = renderSearch();
    const input = screen.getByRole('combobox', { name: 'Quick search claims by ID or name' });

    await user.type(input, 'zzzz-no-match');
    expect(await screen.findByText(/No claims match/)).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('listbox', { name: 'Claim search results' }),
      ).not.toBeInTheDocument(),
    );
    unmount();

    navState.setPathname('/login');
    renderSearch();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});
