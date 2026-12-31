import React from 'react';

interface CurrencyInputProps {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  placeholder?: string;
  helperText?: string;
  required?: boolean;
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  id,
  label,
  value,
  onChange,
  placeholder = '0',
  helperText,
  required = false,
}) => {
  const displayValue = value > 0 ? value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/[^\d]/g, '');
    if (!digits) {
      onChange(0);
      return;
    }
    const parsed = Math.min(100000000000, parseInt(digits, 10));
    onChange(Number.isFinite(parsed) ? parsed : 0);
  };

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-[var(--ink)] mb-1.5">
        {label}
        {required && <span className="text-[var(--status-danger)] ml-0.5">*</span>}
      </label>
      <div className="relative flex items-center">
        <span className="absolute left-3 text-xs font-mono text-[var(--ink-muted)] select-none pointer-events-none">
          Rp
        </span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          value={displayValue}
          onChange={handleChange}
          placeholder={placeholder}
          className="field-input pl-9 idr-num"
        />
      </div>
      {helperText && <p className="text-xs text-[var(--ink-muted)] mt-1">{helperText}</p>}
    </div>
  );
};
