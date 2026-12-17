'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface ShortcutDefinition {
  keys: string;
  description: string;
}

const SHORTCUTS: readonly ShortcutDefinition[] = [
  { keys: '/', description: 'Focus search' },
  { keys: 'j', description: 'Next claim' },
  { keys: 'k', description: 'Previous claim' },
  { keys: 'Enter', description: 'Open focused claim' },
  { keys: '?', description: 'Show shortcuts' },
  { keys: 'Esc', description: 'Close dialog' },
];

export interface ShortcutsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ShortcutsDialog({ open, onOpenChange }: ShortcutsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            Move around the queue without a mouse. Shortcuts are ignored while typing in a form
            field.
          </DialogDescription>
        </DialogHeader>

        <table className="w-full text-sm">
          <caption className="sr-only">Keyboard shortcuts</caption>
          <tbody>
            {SHORTCUTS.map((shortcut) => (
              <tr key={shortcut.keys} className="border-b border-border last:border-b-0">
                <th scope="row" className="w-24 py-2 pr-3 text-left font-normal">
                  <kbd className="inline-flex min-w-6 items-center justify-center rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                    {shortcut.keys}
                  </kbd>
                </th>
                <td className="py-2 text-foreground">{shortcut.description}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="min-h-11 md:min-h-8"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
