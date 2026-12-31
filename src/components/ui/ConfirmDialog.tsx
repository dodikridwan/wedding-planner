import React, { useEffect, useId, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { isConfirmationTextMatched } from '../../utils/workspaceMode';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  requiredConfirmText?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Hapus',
  cancelLabel = 'Batal',
  destructive = true,
  requiredConfirmText,
  onConfirm,
  onCancel,
}) => {
  const [typedText, setTypedText] = useState('');
  const inputId = useId();

  useEffect(() => {
    if (!open) {
      setTypedText('');
    }
  }, [open]);

  const requiresTyping = Boolean(requiredConfirmText);
  const canConfirm = requiresTyping
    ? isConfirmationTextMatched(typedText, requiredConfirmText)
    : true;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm) return;
    onConfirm();
  };

  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidthClass="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        {requiresTyping ? (
          <div
            role="alert"
            className="flex items-start gap-3 p-3.5 rounded-lg bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] text-xs text-[var(--status-danger)] leading-relaxed"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p>{description}</p>
          </div>
        ) : (
          <p className="text-sm text-[var(--ink-muted)] leading-relaxed">{description}</p>
        )}

        {requiresTyping && requiredConfirmText && (
          <div className="space-y-2.5 pt-1">
            <div className="space-y-1.5">
              <p className="text-xs text-[var(--ink-muted)]">
                Untuk melanjutkan, ketik persis kalimat berikut:
              </p>
              <p
                data-testid="confirm-required-phrase"
                className="px-3 py-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)] text-xs font-semibold text-[var(--ink)] select-all"
              >
                {requiredConfirmText}
              </p>
            </div>
            <div>
              <label htmlFor={inputId} className="sr-only">
                Ketik kalimat konfirmasi penghapusan data
              </label>
              <input
                id={inputId}
                type="text"
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                placeholder="Ketik kalimat konfirmasi di atas..."
                autoComplete="off"
                spellCheck={false}
                className="field-input"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button type="button" onClick={onCancel} className="btn-secondary">
            {cancelLabel}
          </button>
          <button
            type="submit"
            disabled={!canConfirm}
            className={destructive ? 'btn-danger' : 'btn-primary'}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
};
