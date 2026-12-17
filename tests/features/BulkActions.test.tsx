import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueueWorkspace } from '@/features/queue/QueueWorkspace';
import {
  applyBulkNote,
  applyBulkReroute,
  formatBulkResultMessage,
  type BulkDecisionService,
} from '@/features/queue/bulkActions';
import type { Decision } from '@/domain/types';
import { createQueryClient } from '@/lib/queryClient';
import { claimService, type ClaimDetail, type ClaimListItem } from '@/services/claimService';
import { ServiceError } from '@/services/errors';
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

function rowCheckboxes(): HTMLInputElement[] {
  return screen.getAllByRole<HTMLInputElement>('checkbox', { name: /^Select claim / });
}

function makeClaim(
  overrides: Partial<ClaimListItem> & Pick<ClaimListItem, 'id' | 'status' | 'queue'>,
): ClaimListItem {
  return {
    claimantName: 'Test Claimant',
    policyId: 'POL-100001',
    type: 'AUTO',
    denialReason: null,
    claimedAmount: 1000,
    reserveAmount: 1000,
    reportedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:01:00.000Z',
    description: 'Test claim description.',
    flags: [],
    version: 1,
    injuryIndicated: false,
    isSimulatedFixture: false,
    ...overrides,
  };
}

function makeFakeService() {
  const submitDecision = vi.fn(async (decision: Decision) => {
    void decision;
    return {
      claim: {} as ClaimDetail,
      entry: [],
    };
  });
  const service: BulkDecisionService = { submitDecision };
  return { service, submitDecision };
}

async function waitForQueue(): Promise<void> {
  await screen.findByText('Showing 1 to 25 of 120 claims', undefined, { timeout: 3000 });
}

describe('Queue bulk selection (AGENT.md Section 21.16)', () => {
  it('supports row selection, mixed header state, select all on page, and clearing selection', async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await waitForQueue();

    const headerCheckbox = screen.getByRole('checkbox', {
      name: 'Select all claims on this page',
    }) as HTMLInputElement;
    expect(headerCheckbox).not.toBeChecked();
    expect(headerCheckbox).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument();

    const firstClaimId = rowLinks()[0]?.textContent ?? '';
    expect(firstClaimId).not.toBe('');
    await user.click(screen.getByRole('checkbox', { name: `Select claim ${firstClaimId}` }));

    expect(headerCheckbox).toHaveAttribute('aria-checked', 'mixed');
    expect(headerCheckbox.indeterminate).toBe(true);

    const bulkBar = screen.getByRole('region', { name: 'Bulk actions' });
    expect(within(bulkBar).getByText('1 selected')).toBeInTheDocument();
    expect(within(bulkBar).getByRole('button', { name: 'Reroute' })).toBeInTheDocument();
    expect(within(bulkBar).getByRole('button', { name: 'Add note' })).toBeInTheDocument();
    expect(within(bulkBar).getByRole('button', { name: 'Clear selection' })).toBeInTheDocument();

    // Selecting all from a mixed state selects every claim on the page.
    await user.click(headerCheckbox);
    expect(headerCheckbox).toBeChecked();
    expect(headerCheckbox).toHaveAttribute('aria-checked', 'true');
    expect(headerCheckbox.indeterminate).toBe(false);
    expect(within(bulkBar).getByText('25 selected')).toBeInTheDocument();
    const checkedRows = rowCheckboxes().filter((checkbox) => checkbox.checked);
    expect(checkedRows).toHaveLength(25);

    await user.click(within(bulkBar).getByRole('button', { name: 'Clear selection' }));
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument();
    expect(headerCheckbox).not.toBeChecked();
    expect(headerCheckbox).toHaveAttribute('aria-checked', 'false');
    expect(rowCheckboxes().every((checkbox) => !checkbox.checked)).toBe(true);

    // Header checkbox toggles all page claims on and off.
    await user.click(headerCheckbox);
    expect(headerCheckbox).toBeChecked();
    expect(rowCheckboxes().every((checkbox) => checkbox.checked)).toBe(true);
    await user.click(headerCheckbox);
    expect(headerCheckbox).not.toBeChecked();
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument();
    expect(rowCheckboxes().every((checkbox) => !checkbox.checked)).toBe(true);
  });

  it('clears selection when the search/filter state changes', async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await waitForQueue();

    const firstClaimId = rowLinks()[0]?.textContent ?? '';
    await user.click(screen.getByRole('checkbox', { name: `Select claim ${firstClaimId}` }));
    expect(screen.getByRole('region', { name: 'Bulk actions' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search claims'), 'CLM-2026-0002');
    await screen.findByText('Showing 1 to 1 of 1 claims', undefined, { timeout: 3000 });
    await waitFor(() => expect(navState.getQuery()).toBe('q=CLM-2026-0002'), {
      timeout: 3000,
    });

    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument();
    const rowCheckbox = screen.getByRole('checkbox', {
      name: 'Select claim CLM-2026-0002',
    }) as HTMLInputElement;
    expect(rowCheckbox).not.toBeChecked();
  });
});

describe('Queue bulk dialogs (AGENT.md Section 21.16)', () => {
  it('validates the bulk reroute dialog before calling the service', async () => {
    const user = userEvent.setup();
    const submitSpy = vi.spyOn(claimService, 'submitDecision');
    renderWorkspace();
    await waitForQueue();

    const firstClaimId = rowLinks()[0]?.textContent ?? '';
    await user.click(screen.getByRole('checkbox', { name: `Select claim ${firstClaimId}` }));
    await user.click(
      within(screen.getByRole('region', { name: 'Bulk actions' })).getByRole('button', {
        name: 'Reroute',
      }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: 'Bulk reroute claims' }),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Reroute claims' }));
    expect(await within(dialog).findByText('Choose a queue.')).toBeInTheDocument();
    expect(
      await within(dialog).findByText('Enter a note of at least 10 characters.'),
    ).toBeInTheDocument();
    expect(submitSpy).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('applies a bulk note to a selected claim and announces the result', async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await waitForQueue();

    await user.type(screen.getByLabelText('Search claims'), 'CLM-2026-0002');
    await screen.findByText('Showing 1 to 1 of 1 claims', undefined, { timeout: 3000 });
    await waitFor(() => expect(navState.getQuery()).toBe('q=CLM-2026-0002'), {
      timeout: 3000,
    });

    await user.click(screen.getByRole('checkbox', { name: 'Select claim CLM-2026-0002' }));
    await user.click(
      within(screen.getByRole('region', { name: 'Bulk actions' })).getByRole('button', {
        name: 'Add note',
      }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Bulk add note' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Add note to claims' }));
    expect(
      await within(dialog).findByText('Enter a note of at least 10 characters.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.type(
      within(dialog).getByLabelText('Note'),
      'Follow up with the claimant next week.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Add note to claims' }));

    const status = await screen.findByRole('status', undefined, { timeout: 3000 });
    expect(status).toHaveTextContent('Applied to 1 claims. 0 skipped.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument();
  });
});

describe('bulkActions helpers (AGENT.md Section 21.16)', () => {
  it('bulk reroute skips statuses that do not allow REROUTE and claims already in the target queue', async () => {
    const openClaim = makeClaim({
      id: 'CLM-2026-0001',
      status: 'OPEN',
      queue: 'SPECIALIST_INJURY',
    });
    const inReviewClaim = makeClaim({
      id: 'CLM-2026-0002',
      status: 'IN_REVIEW',
      queue: 'SPECIALIST_INJURY',
      version: 4,
    });
    const sameQueueClaim = makeClaim({
      id: 'CLM-2026-0003',
      status: 'IN_REVIEW',
      queue: 'STANDARD',
    });
    const claims = [openClaim, inReviewClaim, sameQueueClaim];
    const { service, submitDecision } = makeFakeService();
    const selectedIds = new Set(claims.map((claim) => claim.id));
    const note = 'Moving to standard review queue.';

    const result = await applyBulkReroute(claims, selectedIds, 'STANDARD', note, service);

    expect(submitDecision).toHaveBeenCalledTimes(1);
    expect(submitDecision).toHaveBeenCalledWith({
      action: 'REROUTE',
      claimId: 'CLM-2026-0002',
      expectedVersion: 4,
      newQueue: 'STANDARD',
      note,
    });
    expect(result.applied).toBe(1);
    expect(result.appliedIds).toEqual(['CLM-2026-0002']);
    expect(result.skipped).toEqual([
      { claimId: 'CLM-2026-0001', reason: 'action not available for status Open' },
      { claimId: 'CLM-2026-0003', reason: 'already in Standard' },
    ]);
    expect(formatBulkResultMessage(result)).toBe(
      'Applied to 1 claims. 2 skipped: CLM-2026-0001 (action not available for status Open); CLM-2026-0003 (already in Standard).',
    );
  });

  it('records service errors per claim and formats a zero-skip result', async () => {
    const claimA = makeClaim({
      id: 'CLM-2026-0002',
      status: 'IN_REVIEW',
      queue: 'SPECIALIST_INJURY',
    });
    const claimB = makeClaim({
      id: 'CLM-2026-0003',
      status: 'IN_REVIEW',
      queue: 'SPECIALIST_INJURY',
    });
    const submitDecision = vi
      .fn(async (decision: Decision) => {
        void decision;
        return {
          claim: {} as ClaimDetail,
          entry: [],
        };
      })
      .mockRejectedValueOnce(
        new ServiceError(
          'VERSION_CONFLICT',
          'This claim was updated by someone else. Refresh to see the latest version.',
        ),
      );
    const service: BulkDecisionService = { submitDecision };

    const partial = await applyBulkReroute(
      [claimA, claimB],
      new Set(['CLM-2026-0002', 'CLM-2026-0003']),
      'FAST_TRACK',
      'Move to fast track for quick handling.',
      service,
    );
    expect(partial.applied).toBe(1);
    expect(partial.appliedIds).toEqual(['CLM-2026-0003']);
    expect(partial.skipped).toEqual([
      {
        claimId: 'CLM-2026-0002',
        reason: 'This claim was updated by someone else. Refresh to see the latest version.',
      },
    ]);
    expect(formatBulkResultMessage(partial)).toBe(
      'Applied to 1 claims. 1 skipped: CLM-2026-0002 (This claim was updated by someone else. Refresh to see the latest version).',
    );

    const full = await applyBulkReroute(
      [claimA, claimB],
      new Set(['CLM-2026-0003']),
      'FAST_TRACK',
      'Move to fast track for quick handling.',
      service,
    );
    expect(formatBulkResultMessage(full)).toBe('Applied to 1 claims. 0 skipped.');
  });

  it('bulk add note skips terminal claims and applies to non-terminal claims', async () => {
    const openClaim = makeClaim({ id: 'CLM-2026-0001', status: 'OPEN', queue: 'STANDARD' });
    const infoClaim = makeClaim({
      id: 'CLM-2026-0004',
      status: 'INFO_REQUESTED',
      queue: 'STANDARD',
      version: 3,
    });
    const approvedClaim = makeClaim({
      id: 'CLM-2026-0005',
      status: 'APPROVED',
      queue: 'STANDARD',
    });
    const deniedClaim = makeClaim({
      id: 'CLM-2026-0006',
      status: 'DENIED',
      queue: 'STANDARD',
    });
    const claims = [openClaim, infoClaim, approvedClaim, deniedClaim];
    const { service, submitDecision } = makeFakeService();
    const note = 'Reviewed documents; waiting on next update.';

    const result = await applyBulkNote(
      claims,
      new Set(claims.map((claim) => claim.id)),
      note,
      service,
    );

    expect(submitDecision).toHaveBeenCalledTimes(2);
    expect(submitDecision).toHaveBeenNthCalledWith(1, {
      action: 'ADD_NOTE',
      claimId: 'CLM-2026-0001',
      expectedVersion: 1,
      note,
    });
    expect(submitDecision).toHaveBeenNthCalledWith(2, {
      action: 'ADD_NOTE',
      claimId: 'CLM-2026-0004',
      expectedVersion: 3,
      note,
    });
    expect(result.applied).toBe(2);
    expect(result.appliedIds).toEqual(['CLM-2026-0001', 'CLM-2026-0004']);
    expect(result.skipped).toEqual([
      { claimId: 'CLM-2026-0005', reason: 'claim is closed' },
      { claimId: 'CLM-2026-0006', reason: 'claim is closed' },
    ]);
    expect(formatBulkResultMessage(result)).toBe(
      'Applied to 2 claims. 2 skipped: CLM-2026-0005 (claim is closed); CLM-2026-0006 (claim is closed).',
    );
  });
});
