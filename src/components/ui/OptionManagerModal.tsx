import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import { ConfirmDialog } from './ConfirmDialog';

export interface ManagedOptionItem {
  id: string;
  label: string;
  meta?: string;
}

interface OptionManagerModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  inputLabel: string;
  inputPlaceholder: string;
  items: ManagedOptionItem[];
  emptyMessage: string;
  onAdd: (label: string) => Promise<{ ok: boolean; error?: string }>;
  onDelete: (item: ManagedOptionItem) => Promise<void>;
  deleteConfirmTitle?: (item: ManagedOptionItem) => string;
  deleteConfirmDescription?: (item: ManagedOptionItem) => string;
}

export const OptionManagerModal: React.FC<OptionManagerModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  inputLabel,
  inputPlaceholder,
  items,
  emptyMessage,
  onAdd,
  onDelete,
  deleteConfirmTitle,
  deleteConfirmDescription,
}) => {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedOptionItem | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await onAdd(draft);
    if (!res.ok) {
      setError(res.error ?? 'Gagal menambahkan pilihan.');
      return;
    }
    setDraft('');
  };

  return (
    <>
      <Modal open={open} onClose={onClose} title={title} subtitle={subtitle} maxWidthClass="max-w-md">
        <div className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-2">
            <label htmlFor="opt-mgr-input" className="block text-xs font-medium text-[var(--ink)]">
              {inputLabel}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="opt-mgr-input"
                type="text"
                maxLength={60}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={inputPlaceholder}
                className="field-input flex-1"
              />
              <button type="submit" className="btn-primary shrink-0">
                <Plus className="w-4 h-4" aria-hidden="true" />
                Tambah
              </button>
            </div>
            {error && (
              <p
                role="alert"
                className="text-xs text-[var(--status-danger)] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] rounded-lg px-3 py-2"
              >
                {error}
              </p>
            )}
          </form>

          <div className="border border-[var(--border)] rounded-lg overflow-hidden">
            {items.length === 0 ? (
              <p className="px-4 py-5 text-xs text-[var(--ink-muted)] text-center">{emptyMessage}</p>
            ) : (
              <ul className="divide-y divide-[var(--border)] max-h-72 overflow-y-auto">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-[var(--surface)] hover:bg-[var(--surface-subtle)] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--ink)] truncate">{item.label}</p>
                      {item.meta && (
                        <p className="text-xs text-[var(--ink-muted)] truncate">{item.meta}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Hapus ${item.label}`}
                      className="min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] inline-flex items-center justify-center rounded-md text-[var(--ink-muted)] hover:text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end pt-2 border-t border-[var(--border)]">
            <button type="button" onClick={onClose} className="btn-secondary">
              Selesai
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget && deleteConfirmTitle
            ? deleteConfirmTitle(deleteTarget)
            : `Hapus "${deleteTarget?.label ?? ''}"?`
        }
        description={
          deleteTarget && deleteConfirmDescription
            ? deleteConfirmDescription(deleteTarget)
            : `Pilihan "${deleteTarget?.label ?? ''}" akan dihapus dari daftar. Anda bisa menambahkannya kembali kapan saja.`
        }
        onConfirm={async () => {
          if (deleteTarget) {
            await onDelete(deleteTarget);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
};
