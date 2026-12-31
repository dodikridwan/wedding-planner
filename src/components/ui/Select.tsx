import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly SelectOption<T>[];
  id?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  className?: string;
  triggerToneClass?: string;
  menuMinWidth?: number;
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUpward: boolean;
}

export function Select<T extends string = string>({
  value,
  onChange,
  options,
  id,
  ariaLabel,
  size = 'md',
  className = '',
  triggerToneClass = '',
  menuMinWidth,
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(() =>
    Math.max(
      0,
      options.findIndex((o) => o.value === value)
    )
  );
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const selectedOption = options.find((o) => o.value === value) ?? options[0];

  const computeCoords = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 8;
    const gap = 6;
    const estimatedMenuHeight = Math.min(options.length * 38 + 14, 280);

    const spaceBelow = viewportH - rect.bottom - margin - gap;
    const spaceAbove = rect.top - margin - gap;
    const openUpward = spaceBelow < Math.min(estimatedMenuHeight, 180) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(280, openUpward ? spaceAbove : spaceBelow));

    const targetWidth = Math.min(
      Math.max(rect.width, menuMinWidth ?? (size === 'sm' ? 136 : 190)),
      viewportW - margin * 2
    );
    const clampedLeft = Math.max(margin, Math.min(rect.left, viewportW - targetWidth - margin));

    const top = openUpward
      ? Math.max(margin, rect.top - gap - Math.min(estimatedMenuHeight, maxHeight))
      : rect.bottom + gap;

    setCoords({
      top,
      left: clampedLeft,
      width: targetWidth,
      maxHeight,
      openUpward,
    });
  }, [options.length, menuMinWidth, size]);

  useLayoutEffect(() => {
    if (!open) return;
    computeCoords();
  }, [open, computeCoords]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % options.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setHighlightedIndex(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setHighlightedIndex(options.length - 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const opt = options[highlightedIndex];
        if (opt) {
          onChange(opt.value);
        }
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'Tab') {
        setOpen(false);
      }
    };

    const handleReposition = () => computeCoords();

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, options, highlightedIndex, onChange, computeCoords]);

  const handleToggle = () => {
    if (!open) {
      const idx = options.findIndex((o) => o.value === value);
      setHighlightedIndex(idx >= 0 ? idx : 0);
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (open) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const idx = options.findIndex((o) => o.value === value);
      setHighlightedIndex(idx >= 0 ? idx : 0);
      setOpen(true);
    }
  };

  const sizeClass =
    size === 'sm'
      ? 'min-h-[44px] sm:min-h-[34px] px-3 sm:px-2.5 py-2 sm:py-1.5 text-sm sm:text-xs gap-2 rounded-md'
      : 'min-h-[44px] sm:min-h-[38px] px-3 py-2 text-base sm:text-sm gap-2.5 rounded-lg';

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        onClick={handleToggle}
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex items-center justify-between bg-[var(--surface)] border transition-colors text-left cursor-pointer focus-visible:outline-none focus-visible:border-[var(--accent)] focus-visible:ring-1 focus-visible:ring-[var(--accent)] ${
          open ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : 'border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]'
        } ${sizeClass} ${triggerToneClass || 'text-[var(--ink)]'} ${className}`}
      >
        <span className="truncate">{selectedOption?.label ?? ''}</span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 mr-0.5 text-[var(--ink-muted)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--accent)]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              maxHeight: `${coords.maxHeight}px`,
            }}
            className="z-[70] bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-lg p-1.5 overflow-y-auto dropdown-popover-enter"
          >
            <div className="space-y-0.5">
              {options.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className={`w-full min-h-[44px] sm:min-h-0 flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                      size === 'sm' ? 'text-sm sm:text-xs' : 'text-sm sm:text-[13px]'
                    } ${
                      isSelected
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-on-soft)] font-semibold'
                        : isHighlighted
                        ? 'bg-[var(--surface-subtle)] text-[var(--ink)]'
                        : 'text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Check
                        className="w-3.5 h-3.5 shrink-0 text-[var(--accent-on-soft)]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
