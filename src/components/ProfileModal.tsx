import React, { useEffect, useState } from 'react';
import { usePlanner } from '../context/PlannerContext';
import { Modal } from './ui/Modal';
import { CurrencyInput } from './ui/CurrencyInput';
import { DateInput } from './ui/DateInput';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ open, onClose }) => {
  const { state, updateProfile, showToast } = usePlanner();
  const [groomName, setGroomName] = useState(state.profile.groomName);
  const [brideName, setBrideName] = useState(state.profile.brideName);
  const [weddingDate, setWeddingDate] = useState(state.profile.weddingDate);
  const [weddingBudget, setWeddingBudget] = useState(state.profile.weddingBudget);
  const [seserahanBudget, setSeserahanBudget] = useState(state.profile.seserahanBudget);

  useEffect(() => {
    if (open) {
      setGroomName(state.profile.groomName);
      setBrideName(state.profile.brideName);
      setWeddingDate(state.profile.weddingDate);
      setWeddingBudget(state.profile.weddingBudget);
      setSeserahanBudget(state.profile.seserahanBudget);
    }
  }, [open, state.profile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({
      groomName: groomName.trim(),
      brideName: brideName.trim(),
      weddingDate,
      weddingBudget,
      seserahanBudget,
    });
    showToast('Profil dan tanggal acara disimpan.');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Profil & Tanggal Acara"
      subtitle="Digunakan untuk menghitung sisa hari dan target anggaran."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-groom" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
              Nama Pengantin Pria
            </label>
            <input
              id="prof-groom"
              type="text"
              maxLength={120}
              value={groomName}
              onChange={(e) => setGroomName(e.target.value)}
              placeholder="Nama lengkap atau panggilan"
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="prof-bride" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
              Nama Pengantin Wanita
            </label>
            <input
              id="prof-bride"
              type="text"
              maxLength={120}
              value={brideName}
              onChange={(e) => setBrideName(e.target.value)}
              placeholder="Nama lengkap atau panggilan"
              className="field-input"
            />
          </div>
        </div>

        <div>
          <label htmlFor="prof-date" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
            Tanggal Akad / Resepsi
          </label>
          <DateInput
            id="prof-date"
            value={weddingDate}
            onChange={setWeddingDate}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border)]">
          <CurrencyInput
            id="prof-budget"
            label="Target Anggaran Nikah"
            value={weddingBudget}
            onChange={setWeddingBudget}
            placeholder="100.000.000"
          />
          <CurrencyInput
            id="prof-seserahan"
            label="Target Anggaran Seserahan"
            value={seserahanBudget}
            onChange={setSeserahanBudget}
            placeholder="10.000.000"
          />
        </div>

        <div className="flex items-center justify-between gap-2.5 pt-4 border-t border-[var(--border)]">
          <div>
            {(groomName || brideName || weddingDate) && (
              <button
                type="button"
                onClick={() => {
                  setGroomName('');
                  setBrideName('');
                  setWeddingDate('');
                  setWeddingBudget(0);
                  setSeserahanBudget(0);
                }}
                className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] underline underline-offset-2"
              >
                Kosongkan kolom
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={onClose} className="btn-secondary">
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Simpan
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
