'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface MultiSelectOption {
  value: string;
  label: string;
}

export interface MultiSelectFilterProps {
  id: string;
  label: string;
  options: MultiSelectOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  className?: string;
}

/**
 * Accessible multi-select filter popup (no extra dependencies).
 * Trigger opens a `role="listbox"` with `aria-multiselectable`; options are focusable
 * and support ArrowUp/ArrowDown/Home/End/Space/Enter/Escape/Tab.
 */
export function MultiSelectFilter({
  id,
  label,
  options,
  selected,
  onChange,
  className,
}: MultiSelectFilterProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);

  const listboxId = `${id}-listbox`;
  const selectedLabels = options
    .filter((option) => selected.includes(option.value))
    .map((option) => option.label);
  const firstSelectedLabel = selectedLabels[0] ?? '';
  const summary =
    selectedLabels.length === 0
      ? 'All'
      : selectedLabels.length === 1
        ? firstSelectedLabel
        : `${selectedLabels.length} selected`;
  const accessibleSummary =
    selectedLabels.length === 0
      ? 'All'
      : selectedLabels.length === 1
        ? firstSelectedLabel
        : `${selectedLabels.length} selected: ${selectedLabels.join(', ')}`;

  const closeMenu = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const openMenu = useCallback(() => {
    const firstSelected = options.findIndex((option) => selected.includes(option.value));
    setActiveIndex(firstSelected >= 0 ? firstSelected : 0);
    setOpen(true);
  }, [options, selected]);

  const focusOption = useCallback(
    (index: number) => {
      const count = options.length;
      if (count === 0) return;
      const normalized = ((index % count) + count) % count;
      setActiveIndex(normalized);
      optionRefs.current[normalized]?.focus();
    },
    [options.length],
  );

  const toggleValue = useCallback(
    (value: string) => {
      const next = selected.includes(value)
        ? selected.filter((item) => item !== value)
        : [...selected, value];
      onChange(next);
    },
    [onChange, selected],
  );

  // Move focus into the listbox whenever it opens or the active option changes.
  useEffect(() => {
    if (!open) return;
    const target = optionRefs.current[activeIndex] ?? optionRefs.current[0];
    target?.focus();
  }, [open, activeIndex]);

  // Close when pressing outside the trigger/popup.
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        containerRef.current &&
        !containerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className={cn('relative', className)}
      onBlur={(event) => {
        if (!open) return;
        const next = event.relatedTarget;
        if (next instanceof Node && containerRef.current?.contains(next)) return;
        setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={`${label}: ${accessibleSummary}`}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out md:min-h-8 md:w-auto"
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={(event) => {
          if (
            event.key === 'ArrowDown' ||
            event.key === 'ArrowUp' ||
            event.key === 'Enter' ||
            event.key === ' '
          ) {
            event.preventDefault();
            if (open) {
              closeMenu(true);
            } else {
              openMenu();
            }
          } else if (event.key === 'Escape' && open) {
            event.preventDefault();
            closeMenu(true);
          }
        }}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="text-muted-foreground">{label}</span>
          <span className="truncate font-medium text-foreground">{summary}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out',
            open && 'rotate-180',
          )}
        />
      </button>

      {open ? (
        <div
          id={listboxId}
          role="listbox"
          aria-multiselectable="true"
          aria-label={label}
          className="absolute top-full right-0 z-30 mt-1 max-h-72 w-max min-w-full max-w-[calc(100vw-2rem)] overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground"
        >
          {options.map((option, index) => {
            const isSelected = selected.includes(option.value);

            return (
              <div
                key={option.value}
                ref={(node) => {
                  optionRefs.current[index] = node;
                }}
                id={`${id}-option-${option.value}`}
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                data-active={index === activeIndex ? 'true' : undefined}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring md:min-h-8',
                  index === activeIndex && 'bg-muted',
                  isSelected ? 'font-medium text-foreground' : 'text-foreground',
                )}
                onClick={() => {
                  setActiveIndex(index);
                  toggleValue(option.value);
                }}
                onMouseDown={(event) => {
                  // Keep keyboard focus managed by the component.
                  event.preventDefault();
                }}
                onKeyDown={(event) => {
                  switch (event.key) {
                    case 'ArrowDown':
                      event.preventDefault();
                      focusOption(index + 1);
                      break;
                    case 'ArrowUp':
                      event.preventDefault();
                      focusOption(index - 1);
                      break;
                    case 'Home':
                      event.preventDefault();
                      focusOption(0);
                      break;
                    case 'End':
                      event.preventDefault();
                      focusOption(options.length - 1);
                      break;
                    case ' ':
                    case 'Enter':
                      event.preventDefault();
                      toggleValue(option.value);
                      break;
                    case 'Escape':
                      event.preventDefault();
                      closeMenu(true);
                      break;
                    default:
                      break;
                  }
                }}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center rounded border',
                    isSelected
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-input bg-background',
                  )}
                >
                  {isSelected ? <Check className="size-3" /> : null}
                </span>
                <span>{option.label}</span>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
