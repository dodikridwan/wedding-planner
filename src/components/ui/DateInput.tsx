import React, { useRef } from 'react';
import { Calendar, X } from 'lucide-react';
import { formatDateID } from '../../utils/calculations';

interface DateInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const DateInput: React.FC<DateInputProps> = ({
  id,
  value,
  onChange,
  placeholder = 'Pilih tanggal',
  required = false,
  ariaLabel,
  className = '',
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const openNativePicker = () => {
    const input = inputRef.current;
    if (!input || typeof input.showPicker !== 'function') return;
    try {
      input.showPicker();
    } catch {
      // Some browsers restrict showPicker outside direct user gestures
    }
  };

  const handleClick = () => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: fine)').matches
    ) {
      openNativePicker();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openNativePicker();
    }
  };

  const displayLabel = value ? formatDateID(value) : '';

  return (
    <div
      className={`field-input-wrap relative flex items-center justify-between gap-2 w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-base sm:text-sm leading-[1.35] bg-[var(--surface)] border border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] rounded-lg transition-colors ${className}`}
    >
      <span
        aria-hidden="true"
        className={`truncate pointer-events-none select-none ${
          displayLabel ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)] opacity-85'
        }`}
      >
        {displayLabel || placeholder}
      </span>

      <input
        ref={inputRef}
        id={id}
        type="date"
        required={required}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className="date-input-native absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer outline-none"
      />

      <span className="relative flex items-center gap-1 shrink-0 mr-0.5 pointer-events-none">
        {value && !required && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
              inputRef.current?.focus();
            }}
            aria-label="Hapus tanggal"
            className="pointer-events-auto relative z-20 inline-flex items-center justify-center w-6 h-6 -my-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
        <Calendar className="w-4 h-4 text-[var(--ink-muted)]" aria-hidden="true" />
      </span>
    </div>
  );
};
