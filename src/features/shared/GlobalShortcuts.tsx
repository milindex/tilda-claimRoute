'use client';

import { useCallback, useState } from 'react';
import { ShortcutsDialog } from './ShortcutsDialog';
import { useShortcuts } from './useShortcuts';

/**
 * Registers the global keyboard shortcuts and renders the shortcuts dialog.
 * Mount once in the root layout or providers.
 */
export function GlobalShortcuts() {
  const [open, setOpen] = useState(false);
  const handleOpenShortcuts = useCallback(() => {
    setOpen(true);
  }, []);

  useShortcuts({ onOpenShortcuts: handleOpenShortcuts });

  return <ShortcutsDialog open={open} onOpenChange={setOpen} />;
}
