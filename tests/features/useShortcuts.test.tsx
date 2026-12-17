import Link from 'next/link';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useShortcuts } from '@/features/shared/useShortcuts';

function ShortcutHarness({ onOpenShortcuts }: { onOpenShortcuts?: () => void }) {
  useShortcuts({ onOpenShortcuts });
  return (
    <div>
      <label htmlFor="queue-search">Search claims</label>
      <input id="queue-search" type="search" />
      <input aria-label="other" />
      <Link href="/claims/CLM-2026-0001" data-row-link>
        CLM-2026-0001
      </Link>
      <Link href="/claims/CLM-2026-0002" data-row-link>
        CLM-2026-0002
      </Link>
      <Link href="/claims/CLM-2026-0003" data-row-link>
        CLM-2026-0003
      </Link>
    </div>
  );
}

function dispatchWindowKey(init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  fireEvent(window, event);
  return event;
}

function rowLinks(): HTMLAnchorElement[] {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>('a[data-row-link]'));
}

afterEach(() => {
  cleanup();
  document.body.focus();
});

describe('useShortcuts (AGENT.md Section 21.4 / 21.13)', () => {
  it('focuses the queue search input on / and prevents the default browser action', () => {
    render(<ShortcutHarness onOpenShortcuts={vi.fn()} />);
    const search = document.getElementById('queue-search') as HTMLInputElement;

    const event = dispatchWindowKey({ key: '/' });

    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(search);
  });

  it('moves focus through row links in DOM order with j and k and clamps at the ends', () => {
    render(<ShortcutHarness onOpenShortcuts={vi.fn()} />);
    const [first, second, third] = rowLinks();
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(third).toBeDefined();

    expect(document.activeElement).toBe(document.body);

    fireEvent.keyDown(window, { key: 'j' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(window, { key: 'j' });
    expect(document.activeElement).toBe(second);

    fireEvent.keyDown(window, { key: 'j' });
    expect(document.activeElement).toBe(third);

    fireEvent.keyDown(window, { key: 'j' });
    expect(document.activeElement).toBe(third);

    fireEvent.keyDown(window, { key: 'k' });
    expect(document.activeElement).toBe(second);

    fireEvent.keyDown(window, { key: 'k' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(window, { key: 'k' });
    expect(document.activeElement).toBe(first);
  });

  it('moves focus to the last row link when k is pressed with no row focused', () => {
    render(<ShortcutHarness onOpenShortcuts={vi.fn()} />);
    const links = rowLinks();
    const last = links[links.length - 1];
    expect(last).toBeDefined();

    fireEvent.keyDown(window, { key: 'k' });

    expect(document.activeElement).toBe(last);
  });

  it('ignores shortcuts while typing in an input', () => {
    const onOpenShortcuts = vi.fn();
    render(<ShortcutHarness onOpenShortcuts={onOpenShortcuts} />);
    const search = document.getElementById('queue-search') as HTMLInputElement;
    const other = document.querySelector<HTMLInputElement>('input[aria-label="other"]');
    expect(other).not.toBeNull();
    if (!other) return;

    other.focus();
    expect(document.activeElement).toBe(other);

    const slash = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    fireEvent(other, slash);
    expect(document.activeElement).toBe(other);
    expect(slash.defaultPrevented).toBe(false);

    fireEvent.keyDown(other, { key: 'j' });
    expect(document.activeElement).toBe(other);

    fireEvent.keyDown(other, { key: 'k' });
    expect(document.activeElement).toBe(other);

    fireEvent.keyDown(other, { key: '?' });
    expect(onOpenShortcuts).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(other);
    expect(document.activeElement).not.toBe(search);
  });

  it('opens the shortcuts dialog on ? and prevents the default browser action', () => {
    const onOpenShortcuts = vi.fn();
    render(<ShortcutHarness onOpenShortcuts={onOpenShortcuts} />);

    const event = dispatchWindowKey({ key: '?' });

    expect(onOpenShortcuts).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('ignores shortcuts when ctrl, meta, or alt is held', () => {
    const onOpenShortcuts = vi.fn();
    render(<ShortcutHarness onOpenShortcuts={onOpenShortcuts} />);
    const search = document.getElementById('queue-search') as HTMLInputElement;

    for (const modifier of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      const slash = dispatchWindowKey({ key: '/', ...modifier });
      expect(slash.defaultPrevented).toBe(false);
      expect(document.activeElement).not.toBe(search);

      fireEvent.keyDown(window, { key: 'j', ...modifier });
      expect(document.activeElement).toBe(document.body);

      fireEvent.keyDown(window, { key: 'k', ...modifier });
      expect(document.activeElement).toBe(document.body);

      fireEvent.keyDown(window, { key: '?', ...modifier });
    }

    expect(onOpenShortcuts).not.toHaveBeenCalled();
  });

  it('removes the keydown listener on unmount', () => {
    const onOpenShortcuts = vi.fn();
    const { unmount } = render(<ShortcutHarness onOpenShortcuts={onOpenShortcuts} />);

    fireEvent.keyDown(window, { key: '?' });
    expect(onOpenShortcuts).toHaveBeenCalledTimes(1);

    unmount();
    fireEvent.keyDown(window, { key: '?' });
    expect(onOpenShortcuts).toHaveBeenCalledTimes(1);
  });
});
