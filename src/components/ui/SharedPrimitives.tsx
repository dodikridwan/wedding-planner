import React from 'react';
import { Check, Circle, Clock, Pencil, Trash2 } from 'lucide-react';
import { ItemStatus } from '../../types/planner';
import { Select } from './Select';

export const ITEM_STATUS_OPTIONS: ItemStatus[] = ['Belum', 'On Progress', 'Done'];

export function formatItemStatusLabel(status: ItemStatus): string {
  switch (status) {
    case 'Done':
      return 'Selesai';
    case 'On Progress':
      return 'Proses';
    default:
      return 'Belum';
  }
}

export const StatusBadge: React.FC<{ status: ItemStatus }> = ({ status }) => {
  if (status === 'Done') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-success)] whitespace-nowrap">
        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Selesai
      </span>
    );
  }
  if (status === 'On Progress') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-warning)] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Proses
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] whitespace-nowrap">
      <Circle className="w-3 h-3 shrink-0" aria-hidden="true" />
      Belum
    </span>
  );
};

interface StatusSelectProps {
  value: ItemStatus;
  onChange: (status: ItemStatus) => void;
  ariaLabel: string;
}

export const StatusSelect: React.FC<StatusSelectProps> = ({ value, onChange, ariaLabel }) => {
  const toneClass =
    value === 'Done'
      ? 'text-[var(--status-success)]'
      : value === 'On Progress'
      ? 'text-[var(--status-warning)]'
      : 'text-[var(--ink-muted)]';

  return (
    <Select
      value={value}
      onChange={onChange}
      ariaLabel={ariaLabel}
      size="sm"
      triggerToneClass={toneClass}
      className="font-medium min-w-[96px]"
      menuMinWidth={128}
      options={ITEM_STATUS_OPTIONS.map((opt) => ({
        value: opt,
        label: formatItemStatusLabel(opt),
      }))}
    />
  );
};

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  sublabel?: React.ReactNode;
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger';
  action?: React.ReactNode;
  mono?: boolean;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  sublabel,
  tone = 'default',
  action,
  mono = true,
}) => {
  const valueToneClass =
    tone === 'accent'
      ? 'text-[var(--accent)]'
      : tone === 'success'
      ? 'text-[var(--status-success)]'
      : tone === 'warning'
      ? 'text-[var(--status-warning)]'
      : tone === 'danger'
      ? 'text-[var(--status-danger)]'
      : 'text-[var(--ink)]';

  return (
    <div className="surface-card p-4 sm:p-5 flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--ink-muted)]">{label}</span>
        {action}
      </div>
      <p className={`text-lg sm:text-xl font-semibold ${mono ? 'idr-num' : ''} ${valueToneClass}`}>
        {value}
      </p>
      {sublabel && <div className="text-xs text-[var(--ink-muted)]">{sublabel}</div>}
    </div>
  );
};

interface ActionButtonsProps {
  itemLabel: string;
  onEdit: () => void;
  onDelete: () => void;
}

export const ActionButtons: React.FC<ActionButtonsProps> = ({
  itemLabel,
  onEdit,
  onDelete,
}) => (
  <div className="inline-flex items-center gap-1.5 sm:gap-0.5">
    <button
      type="button"
      onClick={onEdit}
      aria-label={`Ubah ${itemLabel}`}
      className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] rounded-lg transition-colors"
    >
      <Pencil className="w-4 h-4" aria-hidden="true" />
    </button>
    <button
      type="button"
      onClick={onDelete}
      aria-label={`Hapus ${itemLabel}`}
      className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] rounded-lg transition-colors"
    >
      <Trash2 className="w-4 h-4" aria-hidden="true" />
    </button>
  </div>
);

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <div className="surface-card px-6 py-10 text-center">
    <p className="text-sm font-semibold text-[var(--ink)]">{title}</p>
    <p className="text-xs text-[var(--ink-muted)] mt-1.5 max-w-md mx-auto leading-relaxed">
      {description}
    </p>
    {actionLabel && onAction && (
      <button type="button" onClick={onAction} className="btn-primary mt-4">
        {actionLabel}
      </button>
    )}
  </div>
);
