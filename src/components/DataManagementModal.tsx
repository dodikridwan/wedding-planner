import React, { useRef, useState } from 'react';
import { Cloud, Download, FileSpreadsheet, RotateCcw, Upload, UserCheck } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import { Modal } from './ui/Modal';
import { RestoreDefaultDialog } from './RestoreDefaultDialog';

interface DataManagementModalProps {
  open: boolean;
  onClose: () => void;
}

export const DataManagementModal: React.FC<DataManagementModalProps> = ({ open, onClose }) => {
  const {
    user,
    isTemplateMode,
    signInWithGoogle,
    signOutUser,
    exportBackupJson,
    importBackupJson,
    enableTemplateMode,
    switchToUserProfile,
    resetPlannerData,
    showToast,
  } = usePlanner();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const handleExport = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wedding-planner-cadangan-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('File cadangan JSON berhasil diunduh.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await importBackupJson(text);
    if (!res.ok) {
      setImportError(res.error ?? 'File cadangan tidak dapat dibaca. Pastikan format JSON sesuai.');
    } else {
      onClose();
    }
    e.target.value = '';
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Cadangan & Sinkronisasi"
        subtitle="Kelola akun Google, cadangan JSON, contoh data, atau reset."
      >
        <div className="space-y-6">
          <div className="p-4 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--ink)] flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                Sinkronisasi Akun Google
              </h3>
              <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">
                {user
                  ? `Masuk sebagai ${user.email}. Perubahan otomatis tersimpan untuk kedua akun pasangan.`
                  : 'Masuk dengan akun Google terdaftar untuk menyinkronkan data pasangan.'}
              </p>
            </div>
            <div>
              {user ? (
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="btn-secondary"
                >
                  Keluar Akun
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="btn-primary"
                >
                  Masuk dengan Google
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-[var(--ink)]">Cadangan Manual (JSON)</h3>
            {importError && (
              <p
                role="alert"
                className="text-xs text-[var(--status-danger)] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] rounded-lg px-3 py-2"
              >
                {importError}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button type="button" onClick={handleExport} className="btn-secondary w-full">
                <Download className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                Unduh Cadangan
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-secondary w-full"
              >
                <Upload className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                Pulihkan Cadangan
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
                aria-label="Pilih berkas cadangan JSON"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border)] space-y-3">
            <div>
              <h3 className="text-xs font-semibold text-[var(--ink)]">Contoh Data &amp; Reset</h3>
              <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">
                {isTemplateMode
                  ? 'Contoh data sedang aktif. Kembali ke Profil Kita untuk memuat catatan Anda.'
                  : 'Lihat contoh pengisian tanpa mengubah atau menghapus data Anda.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {isTemplateMode ? (
                <button
                  type="button"
                  onClick={async () => {
                    await switchToUserProfile();
                    onClose();
                  }}
                  className="btn-primary"
                >
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                  Kembali ke Profil Kita
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    enableTemplateMode();
                    onClose();
                  }}
                  className="btn-secondary"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                  Lihat Contoh Data
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="btn-danger-outline"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Reset Data Awal
              </button>
            </div>
          </div>
        </div>
      </Modal>

      <RestoreDefaultDialog
        open={confirmResetOpen}
        onConfirm={async () => {
          await resetPlannerData();
          setConfirmResetOpen(false);
          onClose();
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </>
  );
};
