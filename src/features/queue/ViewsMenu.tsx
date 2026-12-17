'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, ChevronDown, Copy, Loader2, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/cn';
import { getServiceErrorMessage, isServiceError } from '@/lib/format';
import { claimService, type SavedView, type SaveViewInput } from '@/services/claimService';

const SAVED_VIEWS_QUERY_KEY = ['saved-views'] as const;
const VIEW_NAME_MIN_LENGTH = 2;
const VIEW_NAME_MAX_LENGTH = 40;
const VIEW_NAME_ERROR = 'View name must be between 2 and 40 characters.';
const MENU_ID = 'views-menu';
const NAME_INPUT_ID = 'views-name';
const NAME_HINT_ID = 'views-name-hint';
const NAME_ERROR_ID = 'views-name-error';
const DIALOG_CONTENT_CLASSES =
  'max-sm:inset-0 max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:flex max-sm:flex-col max-sm:overflow-y-auto max-sm:rounded-none max-sm:content-start sm:max-w-md';
const MENU_ITEM_CLASSES =
  'flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-foreground outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring md:min-h-8';

function validateViewName(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < VIEW_NAME_MIN_LENGTH || trimmed.length > VIEW_NAME_MAX_LENGTH) {
    return VIEW_NAME_ERROR;
  }
  return null;
}

function viewErrorMessage(error: unknown): string {
  if (isServiceError(error) && error.code === 'NOT_FOUND' && error.message.length > 0) {
    return error.message;
  }
  return getServiceErrorMessage(error);
}

/**
 * Saved filter views menu for the queue toolbar (AGENT.md Section 21.17).
 * Lists views backed by the in-memory service, navigates to a saved query string,
 * saves the current URL query, and copies the current full URL to the clipboard.
 */
export function ViewsMenu() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const searchString = searchParams.toString();
  const currentQueryString = searchString.length > 0 ? `?${searchString}` : '';

  const viewsQuery = useQuery({
    queryKey: SAVED_VIEWS_QUERY_KEY,
    queryFn: () => claimService.listViews(),
    staleTime: 30_000,
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [viewName, setViewName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [manualCopyUrl, setManualCopyUrl] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const focusTriggerAfterCloseRef = useRef(false);

  const closeMenu = useCallback((returnFocus: boolean) => {
    setMenuOpen(false);
    setManualCopyUrl(null);
    setDeleteError(null);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const openMenu = useCallback(() => {
    setMenuOpen(true);
    setManualCopyUrl(null);
    setDeleteError(null);
  }, []);

  const saveMutation = useMutation({
    mutationFn: (input: SaveViewInput) => claimService.saveView(input),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: SAVED_VIEWS_QUERY_KEY });
      toast.success(`View "${saved.name}" saved.`);
      focusTriggerAfterCloseRef.current = true;
      setSaveOpen(false);
      setMenuOpen(false);
      setViewName('');
      setNameError(null);
      setSaveError(null);
      setManualCopyUrl(null);
      setDeleteError(null);
    },
    onError: (error) => {
      setSaveError(viewErrorMessage(error));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (view: SavedView) => claimService.deleteView(view.id),
    onSuccess: async (_result, view) => {
      setDeleteError(null);
      await queryClient.invalidateQueries({ queryKey: SAVED_VIEWS_QUERY_KEY });
      toast.success(`View "${view.name}" deleted.`);
    },
    onError: (error) => {
      setDeleteError(viewErrorMessage(error));
    },
  });

  // Move focus into the opened menu (first item when available, otherwise the panel).
  useEffect(() => {
    if (!menuOpen) return;
    const menu = menuRef.current;
    const firstItem = menu?.querySelector<HTMLElement>('[data-view-menu-item]:not([disabled])');
    if (firstItem) {
      firstItem.focus();
    } else {
      menu?.focus();
    }
  }, [menuOpen]);

  // Close the menu when clicking or touching outside it (but not while the save dialog is open).
  useEffect(() => {
    if (!menuOpen) return;

    const handleOutsidePointer = (event: MouseEvent | TouchEvent) => {
      if (saveOpen) return;
      const target = event.target;
      if (
        target instanceof Node &&
        containerRef.current &&
        !containerRef.current.contains(target)
      ) {
        closeMenu(false);
      }
    };

    document.addEventListener('mousedown', handleOutsidePointer);
    document.addEventListener('touchstart', handleOutsidePointer);
    return () => {
      document.removeEventListener('mousedown', handleOutsidePointer);
      document.removeEventListener('touchstart', handleOutsidePointer);
    };
  }, [closeMenu, menuOpen, saveOpen]);

  // After a successful save closes both the dialog and the menu, return focus to the trigger.
  useEffect(() => {
    if (!saveOpen && !menuOpen && focusTriggerAfterCloseRef.current) {
      focusTriggerAfterCloseRef.current = false;
      triggerRef.current?.focus();
    }
  }, [menuOpen, saveOpen]);

  function openSaveDialog() {
    saveMutation.reset();
    setViewName('');
    setNameError(null);
    setSaveError(null);
    setSaveOpen(true);
  }

  function closeSaveDialog() {
    if (saveMutation.isPending) return;
    saveMutation.reset();
    setSaveOpen(false);
    setViewName('');
    setNameError(null);
    setSaveError(null);
  }

  function handleSaveSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveMutation.isPending) return;
    const trimmedName = viewName.trim();
    const validationMessage = validateViewName(trimmedName);
    if (validationMessage !== null) {
      setNameError(validationMessage);
      setSaveError(null);
      return;
    }
    setNameError(null);
    setSaveError(null);
    saveMutation.mutate({ name: trimmedName, query: currentQueryString });
  }

  function handleSelectView(view: SavedView) {
    closeMenu(false);
    router.push(`${pathname}${view.query}`);
  }

  function handleDeleteView(view: SavedView) {
    if (deleteMutation.isPending) return;
    setDeleteError(null);
    deleteMutation.mutate(view);
  }

  async function handleCopyLink() {
    if (typeof window === 'undefined') return;
    const url = window.location.href;
    try {
      if (
        typeof navigator === 'undefined' ||
        navigator.clipboard === undefined ||
        typeof navigator.clipboard.writeText !== 'function'
      ) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(url);
      setManualCopyUrl(null);
      toast.success('Link copied.');
      closeMenu(true);
    } catch {
      setManualCopyUrl(url);
    }
  }

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
      return;
    }

    if (
      event.key !== 'ArrowDown' &&
      event.key !== 'ArrowUp' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }

    const eventTarget = event.target;
    if (eventTarget instanceof HTMLInputElement || eventTarget instanceof HTMLTextAreaElement) {
      return;
    }

    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[data-view-menu-item]:not([disabled])') ?? [],
    );
    if (items.length === 0) return;

    event.preventDefault();
    const activeElement = document.activeElement;
    const currentIndex = items.findIndex((item) => item === activeElement);
    let nextIndex: number;
    if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = items.length - 1;
    } else if (event.key === 'ArrowDown') {
      nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
    } else {
      nextIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
    }
    items[nextIndex]?.focus();
  }

  const savedViews = viewsQuery.data ?? [];

  return (
    <div
      ref={containerRef}
      className="relative"
      onBlur={(event) => {
        if (!menuOpen || saveOpen) return;
        const next = event.relatedTarget;
        if (!(next instanceof Node)) return;
        if (containerRef.current?.contains(next)) return;
        if (next instanceof Element && next.closest('[role="dialog"]') !== null) return;
        closeMenu(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={MENU_ID}
        className={cn(
          buttonVariants({ variant: 'outline' }),
          'min-h-11 w-full justify-center md:min-h-8 md:w-auto',
        )}
        onClick={() => {
          if (menuOpen) {
            closeMenu(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && menuOpen) {
            event.preventDefault();
            event.stopPropagation();
            closeMenu(true);
          }
        }}
      >
        <Bookmark aria-hidden="true" className="size-4" />
        Views
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-4 motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out',
            menuOpen && 'rotate-180',
          )}
        />
      </button>

      {menuOpen ? (
        <div
          ref={menuRef}
          id={MENU_ID}
          role="menu"
          aria-label="Saved views"
          tabIndex={-1}
          onKeyDown={handleMenuKeyDown}
          className="absolute top-full right-0 z-40 mt-1 w-[min(20rem,calc(100vw-2rem))] rounded-lg border border-border bg-popover p-1 text-popover-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {viewsQuery.isPending ? (
            <p
              role="status"
              className="flex items-center gap-2 px-2 py-1.5 text-sm text-muted-foreground"
            >
              <Loader2
                aria-hidden="true"
                className="size-4 animate-spin motion-reduce:animate-none"
              />
              Loading views...
            </p>
          ) : viewsQuery.isError ? (
            <div className="space-y-2 px-2 py-1.5">
              <p role="alert" className="text-sm text-destructive">
                {viewErrorMessage(viewsQuery.error)}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                role="menuitem"
                data-view-menu-item
                onClick={() => {
                  void viewsQuery.refetch();
                }}
                className="min-h-11 md:min-h-8"
              >
                Retry
              </Button>
            </div>
          ) : savedViews.length === 0 ? (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">No saved views yet.</p>
          ) : (
            <div role="none" className="space-y-0.5">
              {savedViews.map((view) => (
                <div key={view.id} role="none" className="flex items-center gap-1">
                  <button
                    type="button"
                    role="menuitem"
                    data-view-menu-item
                    aria-label={`Go to view ${view.name}`}
                    onClick={() => handleSelectView(view)}
                    className={cn(MENU_ITEM_CLASSES, 'min-w-0 flex-1')}
                  >
                    <Bookmark
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                    <span className="truncate">{view.name}</span>
                  </button>
                  <button
                    type="button"
                    data-view-menu-item
                    aria-label={`Delete view ${view.name}`}
                    onClick={() => handleDeleteView(view)}
                    disabled={deleteMutation.isPending}
                    className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-destructive focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 md:size-8"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {deleteError ? (
            <p role="alert" className="px-2 py-1.5 text-sm text-destructive">
              {deleteError}
            </p>
          ) : null}

          <div role="none" className="mt-1 space-y-0.5 border-t border-border pt-1">
            <button
              type="button"
              role="menuitem"
              data-view-menu-item
              onClick={openSaveDialog}
              className={MENU_ITEM_CLASSES}
            >
              <Save aria-hidden="true" className="size-4 text-muted-foreground" />
              Save current view
            </button>
            <button
              type="button"
              role="menuitem"
              data-view-menu-item
              onClick={() => {
                void handleCopyLink();
              }}
              className={MENU_ITEM_CLASSES}
            >
              <Copy aria-hidden="true" className="size-4 text-muted-foreground" />
              Copy link
            </button>
          </div>

          {manualCopyUrl ? (
            <div className="space-y-1.5 border-t border-border px-2 py-2">
              <Label htmlFor="views-copy-url" className="text-xs text-muted-foreground">
                Copy this link manually:
              </Label>
              <Input
                id="views-copy-url"
                type="text"
                readOnly
                value={manualCopyUrl}
                aria-label="Copy link URL"
                onFocus={(event) => {
                  event.currentTarget.select();
                }}
                className="min-h-11 text-xs md:min-h-8"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {saveOpen ? (
        <Dialog
          open={saveOpen}
          onOpenChange={(open) => {
            if (!open) {
              closeSaveDialog();
            }
          }}
        >
          <DialogContent
            className={DIALOG_CONTENT_CLASSES}
            aria-busy={saveMutation.isPending || undefined}
          >
            <DialogHeader>
              <DialogTitle>Save current view</DialogTitle>
              <DialogDescription>
                Save the current filters, sort order, and page as a named view. Saved views are
                simulated and reset when the data resets on reload.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSaveSubmit} noValidate className="flex flex-1 flex-col gap-4">
              <div className="space-y-2">
                <Label htmlFor={NAME_INPUT_ID}>View name</Label>
                <Input
                  id={NAME_INPUT_ID}
                  type="text"
                  value={viewName}
                  autoFocus
                  autoComplete="off"
                  placeholder="For example, High priority investigations"
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={nameError ? NAME_ERROR_ID : NAME_HINT_ID}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    setViewName(nextValue);
                    if (nameError !== null) {
                      setNameError(validateViewName(nextValue));
                    }
                  }}
                  className="min-h-11 md:min-h-8"
                />
                <p id={NAME_HINT_ID} className="text-xs text-muted-foreground">
                  Use 2 to 40 characters.
                </p>
                {nameError ? (
                  <p id={NAME_ERROR_ID} role="alert" className="text-sm text-destructive">
                    {nameError}
                  </p>
                ) : null}
              </div>

              {saveError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
                >
                  {saveError}
                </p>
              ) : null}

              <div className="mt-auto flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeSaveDialog}
                  disabled={saveMutation.isPending}
                  className="min-h-11 md:min-h-8"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="min-h-11 md:min-h-8"
                >
                  {saveMutation.isPending ? (
                    <>
                      <Loader2
                        aria-hidden="true"
                        className="animate-spin motion-reduce:animate-none"
                      />
                      Saving...
                    </>
                  ) : (
                    'Save view'
                  )}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
