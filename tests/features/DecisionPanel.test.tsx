import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DecisionPanel } from '@/features/claim-detail/DecisionPanel';
import { createQueryClient } from '@/lib/queryClient';
import { claimService, type ClaimDetail } from '@/services/claimService';
import { ServiceError } from '@/services/errors';
import { resetStore } from '@/services/serviceStore';
import { installBasePolyfills, stubMatchMedia } from '../helpers/dom';
import { createQueryWrapper } from '../helpers/query';
import { enableFastMockServiceEnv } from '../helpers/serviceEnv';

interface PanelSetup {
  claim: ClaimDetail;
  client: QueryClient;
  onDecisionSuccess: ReturnType<typeof vi.fn>;
  onRefreshClaim: ReturnType<typeof vi.fn>;
  user: ReturnType<typeof userEvent.setup>;
}

let restoreEnv: () => void = () => undefined;
let restoreMedia: () => void = () => undefined;

beforeEach(() => {
  installBasePolyfills();
  restoreMedia = stubMatchMedia(() => false);
  restoreEnv = enableFastMockServiceEnv();
  resetStore();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  restoreMedia();
  restoreEnv();
});

async function setupPanel(): Promise<PanelSetup> {
  const claim = await claimService.getClaim('CLM-2026-0002');
  const claims = await claimService.listClaims();
  const audit = await claimService.getAudit(claim.id);
  const client = createQueryClient();
  client.setQueryData(['claim', claim.id], claim);
  client.setQueryData(['claims'], claims);
  client.setQueryData(['audit', claim.id], audit);

  const onDecisionSuccess = vi.fn();
  const onRefreshClaim = vi.fn();
  const Wrapper = createQueryWrapper(client);
  const user = userEvent.setup();

  render(
    <Wrapper>
      <DecisionPanel
        claim={claim}
        onDecisionSuccess={onDecisionSuccess}
        onRefreshClaim={onRefreshClaim}
      />
    </Wrapper>,
  );

  return { claim, client, onDecisionSuccess, onRefreshClaim, user };
}

async function openApproveDialog(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Approve claim' }));
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByRole('heading', { name: 'Approve claim' })).toBeInTheDocument();
  return dialog;
}

describe('DecisionPanel dialog validation and conflicts (AGENT.md Section 10.4 / 15 / 21.13)', () => {
  it('validates the approved amount and keeps the dialog open without calling the service', async () => {
    const submitSpy = vi.spyOn(claimService, 'submitDecision');
    const { user } = await setupPanel();
    const dialog = await openApproveDialog(user);
    const amountInput = within(dialog).getByLabelText('Approved amount (USD)');
    expect(amountInput).toHaveValue(6400);

    const submitButton = within(dialog).getByRole('button', { name: 'Approve claim' });

    // Empty amount is rejected.
    await user.clear(amountInput);
    await user.click(submitButton);
    expect(await within(dialog).findByText('Enter an approved amount.')).toBeInTheDocument();
    expect(amountInput).toHaveAttribute('aria-invalid', 'true');
    expect(amountInput).toHaveAttribute('aria-describedby');

    // Amount above the claimed amount is rejected with a specific message.
    await user.type(amountInput, '7000');
    await user.click(submitButton);
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(
      'Approved amount cannot be more than the claimed amount ($6,400).',
    );
    expect(amountInput).toHaveAttribute('aria-invalid', 'true');

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Approve claim' })).toBeInTheDocument();
    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('shows the version conflict message, keeps typed values, and refreshes on request', async () => {
    const { claim, user, onRefreshClaim, onDecisionSuccess } = await setupPanel();
    const conflictSpy = vi
      .spyOn(claimService, 'submitDecision')
      .mockRejectedValueOnce(
        new ServiceError(
          'VERSION_CONFLICT',
          'This claim was updated by someone else. Refresh to see the latest version.',
        ),
      );
    const dialog = await openApproveDialog(user);
    const amountInput = within(dialog).getByLabelText('Approved amount (USD)');
    const noteInput = within(dialog).getByLabelText('Note (optional)');
    await user.type(noteInput, 'Approved after review.');

    await user.click(within(dialog).getByRole('button', { name: 'Approve claim' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(
      'This claim was updated by someone else. Refresh to see the latest version.',
    );
    expect(conflictSpy).toHaveBeenCalledTimes(1);
    expect(conflictSpy).toHaveBeenCalledWith({
      action: 'APPROVE',
      claimId: claim.id,
      expectedVersion: claim.version,
      approvedAmount: claim.claimedAmount,
      note: 'Approved after review.',
    });

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(noteInput).toHaveValue('Approved after review.');
    expect(amountInput).toHaveValue(6400);
    expect(onDecisionSuccess).not.toHaveBeenCalled();

    const refreshButton = within(dialog).getByRole('button', { name: 'Refresh claim' });
    expect(refreshButton).toBeInTheDocument();
    await user.click(refreshButton);
    expect(onRefreshClaim).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
