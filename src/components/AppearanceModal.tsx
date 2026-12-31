import React from 'react';
import { Check } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { ACCENT_PALETTES } from '../utils/theme';
import { Modal } from './ui/Modal';

interface AppearanceModalProps {
  open: boolean;
  onClose: () => void;
}

export const AppearanceModal: React.FC<AppearanceModalProps> = ({ open, onClose }) => {
  const { mode, accent, setAccent } = useTheme();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tema Aksen"
      subtitle="Pilih warna aksen yang paling cocok untuk tampilan ruang kerja Anda."
      maxWidthClass="max-w-md"
    >
      <div className="space-y-6">
        <section aria-labelledby="accent-color-heading">
          <h3 id="accent-color-heading" className="text-xs font-semibold text-[var(--ink)] mb-2.5">
            Warna Aksen
          </h3>
          <div
            className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
            role="radiogroup"
            aria-label="Warna aksen"
          >
            {ACCENT_PALETTES.map((palette) => {
              const selected = accent === palette.id;
              const swatchPrimary = mode === 'dark' ? palette.soft : palette.primary;
              const swatchSecondary = mode === 'dark' ? palette.primary : palette.soft;

              return (
                <button
                  key={palette.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setAccent(palette.id)}
                  className={`flex items-center justify-between gap-2 min-h-[44px] sm:min-h-0 px-3 py-2.5 rounded-lg border text-left transition-colors ${
                    selected
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-on-soft)] border-[var(--accent)] font-semibold'
                      : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--border)] hover:bg-[var(--surface-subtle)] font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="relative w-5 h-5 rounded-md border border-[var(--border-strong)] shrink-0 overflow-hidden flex"
                      aria-hidden="true"
                    >
                      <span className="w-3 h-full" style={{ backgroundColor: swatchPrimary }} />
                      <span className="w-2 h-full" style={{ backgroundColor: swatchSecondary }} />
                    </span>
                    <span className="text-xs truncate">{palette.label}</span>
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </section>

        <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between gap-3">
          <p className="text-xs text-[var(--ink-muted)]">Pilihan tersimpan otomatis di perangkat ini.</p>
          <button type="button" onClick={onClose} className="btn-primary">
            Selesai
          </button>
        </div>
      </div>
    </Modal>
  );
};
