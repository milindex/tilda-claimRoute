import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewsMenu } from '@/features/queue/ViewsMenu';
import { createQueryClient } from '@/lib/queryClient';
import { claimService, createClaimService } from '@/services/claimService';
import { ServiceError } from '@/services/errors';
import { resetStore } from '@/services/serviceStore';
import { installBasePolyfills } from '../helpers/dom';
import { createQueryWrapper } from '../helpers/query';
import { enableFastMockServiceEnv } from '../helpers/serviceEnv';

const DEFAULT_QUERY = 'status=IN_REVIEW&sort=amount&dir=desc';

const navState = vi.hoisted(() => {
  let query = 'status=IN_REVIEW&sort=amount&dir=desc';
  const listeners = new Set<() => void>();
  const pushCalls: string[] = [];
  const setQuery = (next: string) => {
    query = next;
    for (const listener of [...listeners]) {
      listener();
    }
  };
  return {
    getQuery: () => query,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    recordPush: (url: string) => {
      pushCalls.push(url);
      const queryIndex = url.indexOf('?');
      setQuery(queryIndex === -1 ? '' : url.slice(queryIndex + 1));
    },
    getPushCalls: () => pushCalls,
    clearListeners: () => {
      listeners.clear();
    },
    reset: () => {
      query = 'status=IN_REVIEW&sort=amount&dir=desc';
      pushCalls.length = 0;
    },
  };
});

const toastState = vi.hoisted(() => {
  const successCalls: string[] = [];
  const errorCalls: string[] = [];
  return {
    successCalls,
    errorCalls,
    reset: () => {
      successCalls.length = 0;
      errorCalls.length = 0;
    },
    toast: {
      success: (message: string) => {
        successCalls.push(message);
      },
      error: (message: string) => {
        errorCalls.push(message);
      },
    },
  };
});

vi.mock('next/navigation', async () => {
  const React = await import('react');
  const router = {
    push: (url: string) => {
      navState.recordPush(url);
    },
    replace: (url: string) => {
      navState.recordPush(url);
    },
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

vi.mock('sonner', () => ({ toast: toastState.toast }));

let restoreEnv: () => void = () => undefined;

beforeEach(() => {
  installBasePolyfills();
  restoreEnv = enableFastMockServiceEnv();
  navState.clearListeners();
  navState.reset();
  toastState.reset();
  resetStore();
});

afterEach(() => {
  cleanup();
  restoreEnv();
  resetStore();
  vi.restoreAllMocks();
});

function renderViewsMenu() {
  const client = createQueryClient();
  const Wrapper = createQueryWrapper(client);
  const user = userEvent.setup();
  render(
    <Wrapper>
      <ViewsMenu />
    </Wrapper>,
  );
  return { client, user };
}

async function openViewsMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Views' }));
  return screen.findByRole('menu', { name: 'Saved views' });
}

function setClipboard(value: { writeText: (text: string) => Promise<void> } | undefined) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value,
  });
}

describe('21.17 saved filter views menu', () => {
  it('validates the view name and saves the current query string', async () => {
    const { user } = renderViewsMenu();
    const menu = await openViewsMenu(user);
    expect(await within(menu).findByText('No saved views yet.')).toBeInTheDocument();

    await user.click(within(menu).getByRole('menuitem', { name: 'Save current view' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Save current view' })).toBeInTheDocument();
    const nameInput = within(dialog).getByLabelText('View name');
    const saveButton = within(dialog).getByRole('button', { name: 'Save view' });

    await user.type(nameInput, 'A');
    await user.click(saveButton);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'View name must be between 2 and 40 characters.',
    );
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(await claimService.listViews()).toHaveLength(0);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.clear(nameInput);
    await user.type(nameInput, 'b'.repeat(41));
    await user.click(saveButton);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'View name must be between 2 and 40 characters.',
    );
    expect(await claimService.listViews()).toHaveLength(0);

    await user.clear(nameInput);
    await user.type(nameInput, 'My review view');
    await user.click(saveButton);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(toastState.successCalls).toContain('View "My review view" saved.'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    const views = await claimService.listViews();
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({
      name: 'My review view',
      query: '?status=IN_REVIEW&sort=amount&dir=desc',
    });

    const reopened = await openViewsMenu(user);
    expect(
      await within(reopened).findByRole('menuitem', { name: 'Go to view My review view' }),
    ).toBeInTheDocument();
  });

  it('navigates to a saved view query string when selected', async () => {
    const service = createClaimService();
    await service.saveView({ name: 'Review by amount', query: `?${DEFAULT_QUERY}` });
    const { user } = renderViewsMenu();

    const menu = await openViewsMenu(user);
    const item = await within(menu).findByRole('menuitem', {
      name: 'Go to view Review by amount',
    });
    await user.click(item);

    expect(navState.getPushCalls()).toEqual(['/queue?status=IN_REVIEW&sort=amount&dir=desc']);
    expect(screen.queryByRole('menu', { name: 'Saved views' })).not.toBeInTheDocument();
    expect(await service.listViews()).toHaveLength(1);
  });

  it('deletes a saved view from the menu', async () => {
    const service = createClaimService();
    await service.saveView({ name: 'Amount review', query: '?sort=amount&dir=desc' });
    const { user } = renderViewsMenu();

    const menu = await openViewsMenu(user);
    await within(menu).findByRole('menuitem', { name: 'Go to view Amount review' });
    await user.click(within(menu).getByRole('button', { name: 'Delete view Amount review' }));

    await waitFor(() =>
      expect(
        within(menu).queryByRole('menuitem', { name: 'Go to view Amount review' }),
      ).not.toBeInTheDocument(),
    );
    expect(await service.listViews()).toEqual([]);
    expect(toastState.successCalls).toContain('View "Amount review" deleted.');
    expect(navState.getPushCalls()).toEqual([]);
    expect(within(menu).getByText('No saved views yet.')).toBeInTheDocument();
  });

  it('copies the current full URL to the clipboard and confirms with a toast', async () => {
    const expectedUrl = window.location.href;
    const { user } = renderViewsMenu();
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });

    const menu = await openViewsMenu(user);
    await user.click(within(menu).getByRole('menuitem', { name: 'Copy link' }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expectedUrl));
    await waitFor(() => expect(toastState.successCalls).toContain('Link copied.'));
    await waitFor(() =>
      expect(screen.queryByRole('menu', { name: 'Saved views' })).not.toBeInTheDocument(),
    );
  });

  it('shows a read-only URL field when copying to the clipboard fails or is unavailable', async () => {
    const expectedUrl = window.location.href;
    const { user } = renderViewsMenu();
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard denied'));
    setClipboard({ writeText });

    const menu = await openViewsMenu(user);
    await user.click(within(menu).getByRole('menuitem', { name: 'Copy link' }));

    expect(await within(menu).findByText('Copy this link manually:')).toBeInTheDocument();
    const manualInput = within(menu).getByRole('textbox', { name: 'Copy link URL' });
    expect(manualInput).toHaveValue(expectedUrl);
    expect(manualInput).toHaveAttribute('readonly');
    expect(screen.getByRole('menu', { name: 'Saved views' })).toBeInTheDocument();
    expect(toastState.successCalls).not.toContain('Link copied.');

    setClipboard(undefined);
    await user.click(within(menu).getByRole('menuitem', { name: 'Copy link' }));
    expect(await within(menu).findByText('Copy this link manually:')).toBeInTheDocument();
    expect(within(menu).getByRole('textbox', { name: 'Copy link URL' })).toHaveValue(expectedUrl);
    expect(writeText).toHaveBeenCalledTimes(1);
  });

  it('closes the menu with Escape and returns focus to the Views trigger', async () => {
    const { user } = renderViewsMenu();
    await openViewsMenu(user);
    await screen.findByText('No saved views yet.');

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('menu', { name: 'Saved views' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Views' })).toHaveFocus();
  });

  it('shows the list error with a Retry action', async () => {
    const listSpy = vi
      .spyOn(claimService, 'listViews')
      .mockRejectedValueOnce(
        new ServiceError('UNAVAILABLE', 'Simulated service outage. Please retry.'),
      );
    const { user } = renderViewsMenu();
    const menu = await openViewsMenu(user);

    expect(await within(menu).findByRole('alert')).toHaveTextContent(
      'The service is temporarily unavailable. Try again.',
    );
    await user.click(within(menu).getByRole('menuitem', { name: 'Retry' }));
    expect(await within(menu).findByText('No saved views yet.')).toBeInTheDocument();
    expect(listSpy).toHaveBeenCalledTimes(2);
  });
});
