import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AssistantPanel } from '@/features/claim-detail/AssistantPanel';
import { claimService, type ClaimDetail } from '@/services/claimService';
import { resetStore } from '@/services/serviceStore';
import { stubMatchMedia } from '../helpers/dom';
import { enableFastMockServiceEnv } from '../helpers/serviceEnv';

const CAPTION =
  "Rule-based summary built from this claim's flags, routing, and documents. No AI model is called.";

const EXPECTED_LINES = [
  'This claim is in review in the injury specialist queue.',
  '1 flag raised: Injury reported.',
  '2 documents attached: Photos, Medical note.',
  'Check the injury documentation with the specialist before any payment.',
  'Reserve is $6,400 while the claim remains open.',
];

let restoreEnv: () => void = () => undefined;
let restoreMedia: () => void = () => undefined;

beforeEach(() => {
  restoreEnv = enableFastMockServiceEnv();
  resetStore();
  restoreMedia = stubMatchMedia(() => false);
});

afterEach(() => {
  cleanup();
  restoreMedia();
  restoreEnv();
});

async function loadFixtureClaim(id: string): Promise<ClaimDetail> {
  return claimService.getClaim(id);
}

function getVisibleStream(): HTMLElement {
  const panel = screen.getByRole('region', { name: 'Review assistant' });
  const visible = panel.querySelector<HTMLElement>('div[aria-hidden="true"]');
  if (!visible) {
    throw new Error('Visible streamed summary container not found');
  }
  return visible;
}

describe('AssistantPanel (AGENT.md Section 21.8 / 21.13, user override D8)', () => {
  it('shows the heading, caption, and immediate full accessible summary without a Simulated chip', async () => {
    const claim = await loadFixtureClaim('CLM-2026-0002');
    render(<AssistantPanel claim={claim} />);

    const heading = screen.getByRole('heading', { level: 2, name: 'Review assistant' });
    expect(heading.querySelector('svg')).not.toBeNull();
    const panel = screen.getByRole('region', { name: 'Review assistant' });
    expect(within(panel).getByText(CAPTION)).toBeInTheDocument();
    expect(within(panel).queryByText('Simulated')).not.toBeInTheDocument();
    expect(within(panel).queryByText(/simulated/i)).not.toBeInTheDocument();

    // Full summary is available to assistive tech immediately, before any timer ticks.
    const srOnly = panel.querySelector<HTMLElement>('.sr-only');
    expect(srOnly).not.toBeNull();
    if (!srOnly) return;
    expect(Array.from(srOnly.querySelectorAll('p')).map((p) => p.textContent)).toEqual(
      EXPECTED_LINES,
    );
    expect(srOnly).toHaveTextContent(EXPECTED_LINES[3] ?? '');

    // The visible streamed copy starts empty and is hidden from assistive tech.
    const visible = getVisibleStream();
    expect(visible).toHaveAttribute('aria-hidden', 'true');
    expect(visible.textContent).toBe('');

    const lowerText = (panel.textContent ?? '').toLowerCase();
    expect(lowerText).not.toContain('fraud');
    expect(lowerText).not.toContain('suspicious');
    expect(lowerText).not.toContain('guilty');
  });

  it('streams the full summary word by word and Regenerate restarts the reveal with the same text', async () => {
    const claim = await loadFixtureClaim('CLM-2026-0002');
    const user = userEvent.setup();
    render(<AssistantPanel claim={claim} />);
    const visible = getVisibleStream();
    const fullTextLength = EXPECTED_LINES.join('').length;

    await waitFor(
      () => {
        expect(Array.from(visible.querySelectorAll('p')).map((p) => p.textContent)).toEqual(
          EXPECTED_LINES,
        );
      },
      { timeout: 6000 },
    );

    await user.click(screen.getByRole('button', { name: 'Regenerate' }));

    await waitFor(() => {
      expect((visible.textContent ?? '').length).toBeLessThan(fullTextLength);
    });

    await waitFor(
      () => {
        expect(Array.from(visible.querySelectorAll('p')).map((p) => p.textContent)).toEqual(
          EXPECTED_LINES,
        );
      },
      { timeout: 6000 },
    );
  });

  it('reveals all lines immediately when prefers-reduced-motion is set', async () => {
    restoreMedia();
    restoreMedia = stubMatchMedia((query) => query === '(prefers-reduced-motion: reduce)');

    const claim = await loadFixtureClaim('CLM-2026-0002');
    render(<AssistantPanel claim={claim} />);

    const visible = getVisibleStream();
    expect(Array.from(visible.querySelectorAll('p')).map((p) => p.textContent)).toEqual(
      EXPECTED_LINES,
    );
    const panel = screen.getByRole('region', { name: 'Review assistant' });
    const srOnly = panel.querySelector<HTMLElement>('.sr-only');
    expect(srOnly).not.toBeNull();
  });
});
