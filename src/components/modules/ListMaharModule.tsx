import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { usePlanner } from '../../context/PlannerContext';
import { ItemStatus, MaharItem } from '../../types/planner';
import { computeMaharSummary, formatIDR } from '../../utils/calculations';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { CurrencyInput } from '../ui/CurrencyInput';
import { Select } from '../ui/Select';
import {
  ActionButtons,
  EmptyState,
  ITEM_STATUS_OPTIONS,
  StatCard,
  StatusBadge,
  StatusSelect,
  formatItemStatusLabel,
} from '../ui/SharedPrimitives';

interface MaharFormState {
  namaBarang: string;
  spesifikasi: string;
  anggaran: number;
  realisasi: number;
  status: ItemStatus;
  keterangan: string;
}

const emptyMahar = (): MaharFormState => ({
  namaBarang: '',
  spesifikasi: '',
  anggaran: 0,
  realisasi: 0,
  status: 'Belum',
  keterangan: '',
});

export const ListMaharModule: React.FC = () => {
  const { state, addMaharItem, updateMaharItem, deleteMaharItem, showToast } = usePlanner();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MaharFormState>(emptyMahar());
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MaharItem | null>(null);

  const summary = useMemo(() => computeMaharSummary(state.maharItems), [state.maharItems]);

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyMahar());
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: MaharItem) => {
    setEditingId(item.id);
    setForm({
      namaBarang: item.namaBarang,
      spesifikasi: item.spesifikasi,
      anggaran: item.anggaran,
      realisasi: item.realisasi,
      status: item.status,
      keterangan: item.keterangan,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.namaBarang.trim()) {
      setFormError('Nama mahar wajib diisi.');
      return;
    }
    const payload = {
      ...form,
      namaBarang: form.namaBarang.trim(),
      spesifikasi: form.spesifikasi.trim(),
      keterangan: form.keterangan.trim(),
    };
    if (editingId) {
      await updateMaharItem(editingId, payload);
      showToast(`Mahar "${payload.namaBarang}" diperbarui.`);
    } else {
      await addMaharItem(payload);
      showToast(`"${payload.namaBarang}" ditambahkan ke mahar.`);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <section aria-label="Ringkasan mahar" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label="Total Perkiraan"
          value={formatIDR(summary.totalAnggaran)}
          sublabel={`${summary.totalCount} rincian mahar`}
        />
        <StatCard
          label="Total Biaya"
          value={formatIDR(summary.totalRealisasi)}
          sublabel={
            <span className="text-[var(--status-success)] font-medium">
              {summary.doneCount} dari {summary.totalCount} sudah siap
            </span>
          }
        />
        <StatCard
          label="Selisih Anggaran"
          tone={summary.selisih < 0 ? 'danger' : 'success'}
          value={formatIDR(summary.selisih)}
          sublabel="Perkiraan dikurangi total biaya"
        />
      </section>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
        <p className="text-xs text-[var(--ink-muted)]">
          Catat logam mulia, cincin nikah, uang tunai, alat salat, atau bingkai mahar.
        </p>
        <button type="button" onClick={openAdd} className="btn-primary shrink-0">
          <Plus className="w-4 h-4" aria-hidden="true" />
          Tambah Mahar
        </button>
      </div>

      {state.maharItems.length === 0 ? (
        <EmptyState
          title="Belum ada catatan mahar"
          description="Tambahkan rincian mahar beserta berat, kadar, atau perkiraan biayanya."
          actionLabel="Tambah Mahar"
          onAction={openAdd}
        />
      ) : (
        <section className="surface-card overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--surface-subtle)] border-b border-[var(--border)] text-xs font-semibold text-[var(--ink-muted)]">
                  <th className="py-3 px-5">Nama Mahar</th>
                  <th className="py-3 px-3">Spesifikasi</th>
                  <th className="py-3 px-3 text-right">Perkiraan</th>
                  <th className="py-3 px-3 text-right">Total Biaya</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Keterangan</th>
                  <th className="py-3 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] text-sm">
                {state.maharItems.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-[var(--surface-subtle)] transition-colors"
                  >
                    <td className="py-3 px-5 font-medium text-[var(--ink)]">{item.namaBarang}</td>
                    <td className="py-3 px-3 text-xs text-[var(--ink-muted)]">
                      {item.spesifikasi || '-'}
                    </td>
                    <td className="py-3 px-3 text-right idr-num text-xs text-[var(--ink-muted)]">
                      {formatIDR(item.anggaran)}
                    </td>
                    <td className="py-3 px-3 text-right idr-num text-xs font-medium text-[var(--ink)]">
                      {formatIDR(item.realisasi)}
                    </td>
                    <td className="py-3 px-3">
                      <StatusSelect
                        value={item.status}
                        ariaLabel={`Status mahar ${item.namaBarang}`}
                        onChange={(status) => void updateMaharItem(item.id, { status })}
                      />
                    </td>
                    <td className="py-3 px-3 text-xs text-[var(--ink-muted)] max-w-[180px] truncate">
                      {item.keterangan || '-'}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <ActionButtons
                        itemLabel={`mahar ${item.namaBarang}`}
                        onEdit={() => openEdit(item)}
                        onDelete={() => setDeleteTarget(item)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[var(--surface-subtle)] border-t border-[var(--border)] text-xs font-semibold">
                  <td colSpan={2} className="py-3 px-5 text-[var(--ink)]">
                    Total Mahar
                  </td>
                  <td className="py-3 px-3 text-right idr-num text-[var(--ink-muted)]">
                    {formatIDR(summary.totalAnggaran)}
                  </td>
                  <td className="py-3 px-3 text-right idr-num text-[var(--ink)]">
                    {formatIDR(summary.totalRealisasi)}
                  </td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="md:hidden divide-y divide-[var(--border)]">
            {state.maharItems.map((item) => (
              <div key={item.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--ink)]">{item.namaBarang}</p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-[var(--ink-muted)]">
                      <span>{item.spesifikasi || 'Tanpa spesifikasi'}</span>
                      <span aria-hidden="true">·</span>
                      <StatusBadge status={item.status} />
                    </div>
                  </div>
                  <ActionButtons
                    itemLabel={`mahar ${item.namaBarang}`}
                    onEdit={() => openEdit(item)}
                    onDelete={() => setDeleteTarget(item)}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-[var(--border)]">
                  <span className="text-[var(--ink-muted)]">
                    Perkiraan:{' '}
                    <strong className="idr-num text-[var(--ink)]">
                      {formatIDR(item.anggaran)}
                    </strong>
                  </span>
                  <span className="text-[var(--ink-muted)]">
                    Total Biaya:{' '}
                    <strong className="idr-num text-[var(--ink)]">
                      {formatIDR(item.realisasi)}
                    </strong>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Ubah Rincian Mahar' : 'Tambah Rincian Mahar'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <p
              role="alert"
              className="text-xs text-[var(--status-danger)] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] rounded-lg px-3 py-2"
            >
              {formError}
            </p>
          )}
          <div>
            <label htmlFor="mh-name" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
              Nama Mahar <span className="text-[var(--status-danger)]">*</span>
            </label>
            <input
              id="mh-name"
              type="text"
              required
              maxLength={160}
              value={form.namaBarang}
              onChange={(e) => setForm((f) => ({ ...f, namaBarang: e.target.value }))}
              placeholder="Misal: Logam Mulia, Cincin Nikah"
              className="field-input"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="mh-spec"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Spesifikasi
              </label>
              <input
                id="mh-spec"
                type="text"
                maxLength={240}
                value={form.spesifikasi}
                onChange={(e) => setForm((f) => ({ ...f, spesifikasi: e.target.value }))}
                placeholder="Berat, kadar, atau ukuran"
                className="field-input"
              />
            </div>
            <div>
              <label
                htmlFor="mh-status"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Status
              </label>
              <Select
                id="mh-status"
                ariaLabel="Status"
                value={form.status}
                onChange={(val) => setForm((f) => ({ ...f, status: val }))}
                className="w-full"
                options={ITEM_STATUS_OPTIONS.map((st) => ({
                  value: st,
                  label: formatItemStatusLabel(st),
                }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <CurrencyInput
              id="mh-anggaran"
              label="Perkiraan Biaya"
              value={form.anggaran}
              onChange={(v) => setForm((f) => ({ ...f, anggaran: v }))}
            />
            <CurrencyInput
              id="mh-realisasi"
              label="Total Biaya"
              value={form.realisasi}
              onChange={(v) => setForm((f) => ({ ...f, realisasi: v }))}
            />
          </div>

          <div>
            <label htmlFor="mh-ket" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
              Keterangan
            </label>
            <input
              id="mh-ket"
              type="text"
              maxLength={400}
              value={form.keterangan}
              onChange={(e) => setForm((f) => ({ ...f, keterangan: e.target.value }))}
              placeholder="Catatan toko, penyimpanan, atau tanggal beli"
              className="field-input"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border)]">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" className="btn-primary">
              {editingId ? 'Simpan' : 'Tambah'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus rincian mahar?"
        description={`"${deleteTarget?.namaBarang ?? ''}" akan dihapus dari daftar mahar.`}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteMaharItem(deleteTarget.id);
            showToast('Rincian mahar dihapus.');
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
