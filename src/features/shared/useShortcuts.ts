'use client';

import { useEffect, useRef } from 'react';

export interface UseShortcutsOptions {
  /** Called when the user presses `?`. */
  onOpenShortcuts?: () => void;
}

const ROW_LINK_SELECTOR = 'a[data-row-link]';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  if (target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) {
    return true;
  }
  return false;
}

function moveRowFocus(direction: 1 | -1): void {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(ROW_LINK_SELECTOR));
  if (links.length === 0) {
    return;
  }

  const active = document.activeElement;
  const currentIndex = links.findIndex((link) => link === active);

  let nextIndex: number;
  if (currentIndex === -1) {
    nextIndex = direction === 1 ? 0 : links.length - 1;
  } else {
    nextIndex = Math.min(Math.max(currentIndex + direction, 0), links.length - 1);
  }

  links[nextIndex]?.focus();
}

/**
 * Global keyboard shortcuts (AGENT.md Section 21.4):
 * `/` focuses the queue search input, `j`/`k` move focus between claim row links
 * (`a[data-row-link]`) in DOM order, and `?` opens the shortcuts dialog.
 * Shortcuts are ignored while typing in an input, textarea, select, or contentEditable
 * element, and when a modifier key is held.
 */
export function useShortcuts(options?: UseShortcutsOptions): void {
  const onOpenShortcutsRef = useRef(options?.onOpenShortcuts);

  useEffect(() => {
    onOpenShortcutsRef.current = options?.onOpenShortcuts;
  }, [options?.onOpenShortcuts]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) {
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (isTypingTarget(event.target)) {
        return;
      }

      switch (event.key) {
        case '/': {
          event.preventDefault();
          const search = document.getElementById('queue-search');
          if (search instanceof HTMLElement) {
            search.focus();
          }
          break;
        }
        case 'j': {
          moveRowFocus(1);
          break;
        }
        case 'k': {
          moveRowFocus(-1);
          break;
        }
        case '?': {
          event.preventDefault();
          onOpenShortcutsRef.current?.();
          break;
        }
        default:
          break;
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);
}
