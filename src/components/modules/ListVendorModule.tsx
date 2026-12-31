import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { usePlanner } from '../../context/PlannerContext';
import { BudgetCategoryId, VendorDealStatus, VendorItem } from '../../types/planner';
import { computeVendorSummary, formatDateID, formatIDR } from '../../utils/calculations';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { CurrencyInput } from '../ui/CurrencyInput';
import { OptionManagerModal } from '../ui/OptionManagerModal';
import { DateInput } from '../ui/DateInput';
import { Select } from '../ui/Select';
import { ActionButtons, EmptyState, StatCard } from '../ui/SharedPrimitives';

const DEAL_STATUSES: VendorDealStatus[] = ['Survei', 'Shortlist', 'Deal', 'Batal'];

function formatDealStatusLabel(status: VendorDealStatus): string {
  switch (status) {
    case 'Shortlist':
      return 'Pilihan';
    case 'Deal':
      return 'Sepakat';
    default:
      return status;
  }
}

interface VendorFormState {
  name: string;
  categoryId: BudgetCategoryId;
  contact: string;
  packageDesc: string;
  estimatedPrice: number;
  agreedPrice: number;
  deposit: number;
  dealStatus: VendorDealStatus;
  paymentDeadline: string;
  notes: string;
}

const emptyVendor = (defaultCategoryId: BudgetCategoryId = 'tempat'): VendorFormState => ({
  name: '',
  categoryId: defaultCategoryId,
  contact: '',
  packageDesc: '',
  estimatedPrice: 0,
  agreedPrice: 0,
  deposit: 0,
  dealStatus: 'Survei',
  paymentDeadline: '',
  notes: '',
});

export const ListVendorModule: React.FC = () => {
  const {
    state,
    addBudgetCategory,
    deleteBudgetCategory,
    addVendor,
    updateVendor,
    deleteVendor,
    syncVendorToBudget,
    showToast,
  } = usePlanner();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'Semua' | BudgetCategoryId>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | VendorDealStatus>('Semua');

  const [modalOpen, setModalOpen] = useState(false);
  const [manageCatOpen, setManageCatOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<VendorFormState>(
    emptyVendor(state.budgetCategories[0]?.id ?? 'tempat')
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VendorItem | null>(null);

  const summary = useMemo(() => computeVendorSummary(state.vendors), [state.vendors]);

  const activeCatFilter = useMemo(() => {
    if (catFilter === 'Semua') return 'Semua';
    return state.budgetCategories.some((c) => c.id === catFilter) ? catFilter : 'Semua';
  }, [catFilter, state.budgetCategories]);

  const filteredVendors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.vendors.filter((v) => {
      const matchText =
        !q ||
        v.name.toLowerCase().includes(q) ||
        v.contact.toLowerCase().includes(q) ||
        v.packageDesc.toLowerCase().includes(q);
      const matchCat = activeCatFilter === 'Semua' || v.categoryId === activeCatFilter;
      const matchStatus = statusFilter === 'Semua' || v.dealStatus === statusFilter;
      return matchText && matchCat && matchStatus;
    });
  }, [state.vendors, search, activeCatFilter, statusFilter]);

  const getCategoryLabel = (id: BudgetCategoryId) =>
    state.budgetCategories.find((c) => c.id === id)?.label ?? id;

  const isSyncedToBudget = (vendorId: string) =>
    state.budgetItems.some((b) => b.vendorId === vendorId);

  const openAdd = () => {
    const fallbackCat = state.budgetCategories[0]?.id ?? '';
    if (!fallbackCat) {
      setManageCatOpen(true);
      showToast('Tambahkan kategori layanan terlebih dahulu.');
      return;
    }
    setEditingId(null);
    setForm(emptyVendor(fallbackCat));
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (v: VendorItem) => {
    setEditingId(v.id);
    setForm({
      name: v.name,
      categoryId: v.categoryId,
      contact: v.contact,
      packageDesc: v.packageDesc,
      estimatedPrice: v.estimatedPrice,
      agreedPrice: v.agreedPrice,
      deposit: v.deposit,
      dealStatus: v.dealStatus,
      paymentDeadline: v.paymentDeadline ?? '',
      notes: v.notes,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Nama vendor wajib diisi.');
      return;
    }
    const payload = {
      ...form,
      name: form.name.trim(),
      contact: form.contact.trim(),
      packageDesc: form.packageDesc.trim(),
      paymentDeadline: form.paymentDeadline.trim(),
      notes: form.notes.trim(),
    };
    if (editingId) {
      await updateVendor(editingId, payload);
      showToast(`Vendor "${payload.name}" diperbarui.`);
    } else {
      await addVendor(payload);
      showToast(`Vendor "${payload.name}" ditambahkan.`);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <section aria-label="Ringkasan vendor" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Vendor"
          value={summary.totalVendors}
          sublabel={
            <span className="text-[var(--status-success)] font-medium">
              {summary.dealCount} sudah sepakat
            </span>
          }
        />
        <StatCard
          label="Total Harga Sepakat"
          value={formatIDR(summary.totalAgreed)}
          sublabel="Vendor aktif"
        />
        <StatCard
          label="Uang Muka Terbayar"
          tone="success"
          value={formatIDR(summary.totalDeposit)}
          sublabel="Total pembayaran awal"
        />
        <StatCard
          label="Sisa Pelunasan"
          tone="warning"
          value={formatIDR(summary.totalRemaining)}
          sublabel="Belum dilunasi"
        />
      </section>

      <section className="flex flex-col xl:flex-row xl:flex-wrap xl:items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[220px] sm:max-w-sm">
            <Search
              className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari vendor, paket, atau kontak..."
              aria-label="Cari vendor"
              className="field-input pl-9"
            />
          </div>
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:flex-wrap">
            <Select
              ariaLabel="Filter kategori vendor"
              value={activeCatFilter}
              onChange={(val) => setCatFilter(val as 'Semua' | BudgetCategoryId)}
              className="w-full sm:w-auto text-xs font-medium min-w-0 sm:min-w-[152px]"
              menuMinWidth={200}
              options={[
                { value: 'Semua', label: 'Semua kategori' },
                ...state.budgetCategories.map((c) => ({ value: c.id, label: c.label })),
              ]}
            />

            <Select
              ariaLabel="Filter status vendor"
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as 'Semua' | VendorDealStatus)}
              className="w-full sm:w-auto text-xs font-medium min-w-0 sm:min-w-[140px]"
              menuMinWidth={165}
              options={[
                { value: 'Semua', label: 'Semua status' },
                ...DEAL_STATUSES.map((s) => ({
                  value: s,
                  label: formatDealStatusLabel(s),
                })),
              ]}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setManageCatOpen(true)}
            className="btn-secondary flex-1 sm:flex-none shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            Kelola Kategori
          </button>

          <button
            type="button"
            onClick={openAdd}
            className="btn-primary flex-1 sm:flex-none shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Tambah Vendor
          </button>
        </div>
      </section>

      {filteredVendors.length === 0 ? (
        <EmptyState
          title={
            state.vendors.length === 0 ? 'Belum ada catatan vendor' : 'Tidak ada vendor yang cocok'
          }
          description={
            state.vendors.length === 0
              ? 'Simpan kontak, rincian paket, harga sepakat, dan uang muka agar mudah disinkronkan ke anggaran.'
              : 'Ubah kata kunci pencarian atau filter kategori untuk melihat vendor lainnya.'
          }
          actionLabel={state.vendors.length === 0 ? 'Tambah Vendor' : 'Atur Ulang Filter'}
          onAction={
            state.vendors.length === 0
              ? openAdd
              : () => {
                  setSearch('');
                  setCatFilter('Semua');
                  setStatusFilter('Semua');
                }
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredVendors.map((v) => {
            const remaining = Math.max(0, v.agreedPrice - v.deposit);
            const paymentLabel =
              v.agreedPrice === 0
                ? 'Harga belum disepakati'
                : remaining === 0
                ? 'Lunas'
                : `Sisa ${formatIDR(remaining)}`;
            const synced = isSyncedToBudget(v.id);

            return (
              <article
                key={v.id}
                className="surface-card p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-[var(--ink-muted)]">
                        {getCategoryLabel(v.categoryId)} ·{' '}
                        <span
                          className={
                            v.dealStatus === 'Deal'
                              ? 'text-[var(--status-success)] font-medium'
                              : v.dealStatus === 'Batal'
                              ? 'text-[var(--status-danger)] font-medium'
                              : 'text-[var(--status-warning)] font-medium'
                          }
                        >
                          {formatDealStatusLabel(v.dealStatus)}
                        </span>
                      </p>
                      <h3 className="text-base font-semibold text-[var(--ink)] mt-1">{v.name}</h3>
                      {v.contact && (
                        <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                          Kontak: {v.contact}
                        </p>
                      )}
                    </div>
                    <ActionButtons
                      itemLabel={`vendor ${v.name}`}
                      onEdit={() => openEdit(v)}
                      onDelete={() => setDeleteTarget(v)}
                    />
                  </div>

                  {v.packageDesc && (
                    <p className="text-xs text-[var(--ink-muted)] mt-3 leading-relaxed">
                      {v.packageDesc}
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2.5 mt-4 pt-3 border-t border-[var(--border)] text-xs">
                    <div className="min-w-0">
                      <span className="text-[var(--ink-muted)] block">Perkiraan</span>
                      <span className="idr-num text-[var(--ink-muted)]">
                        {formatIDR(v.estimatedPrice)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[var(--ink-muted)] block">Harga Sepakat</span>
                      <span className="idr-num font-semibold text-[var(--ink)]">
                        {formatIDR(v.agreedPrice)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[var(--ink-muted)] block">Uang Muka</span>
                      <span className="idr-num text-[var(--status-success)]">
                        {formatIDR(v.deposit)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--border)] flex-wrap">
                  <div className="flex flex-col gap-0.5">
                    <span
                      className={`text-xs idr-num font-medium ${
                        remaining === 0 && v.agreedPrice > 0
                          ? 'text-[var(--status-success)]'
                          : remaining > 0
                          ? 'text-[var(--status-warning)]'
                          : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {paymentLabel}
                    </span>
                    {v.paymentDeadline && (
                      <span className="text-[11px] text-[var(--ink-muted)]">
                        Jatuh tempo: {formatDateID(v.paymentDeadline)}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void syncVendorToBudget(v)}
                    className="inline-flex items-center gap-1.5 text-xs link-accent whitespace-nowrap"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    {synced ? 'Perbarui di Anggaran' : 'Salin ke Anggaran'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Ubah Vendor' : 'Tambah Vendor'}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="vn-name" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Nama Vendor <span className="text-[var(--status-danger)]">*</span>
              </label>
              <input
                id="vn-name"
                type="text"
                required
                maxLength={160}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Nama penyedia layanan"
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="vn-cat" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Kategori Layanan
              </label>
              <Select
                id="vn-cat"
                ariaLabel="Kategori Layanan"
                value={form.categoryId}
                onChange={(val) => setForm((f) => ({ ...f, categoryId: val }))}
                className="w-full"
                options={[
                  ...state.budgetCategories.map((c) => ({ value: c.id, label: c.label })),
                  ...(form.categoryId &&
                  !state.budgetCategories.some((c) => c.id === form.categoryId)
                    ? [{ value: form.categoryId, label: form.categoryId }]
                    : []),
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="vn-contact"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Kontak (WhatsApp / Instagram)
              </label>
              <input
                id="vn-contact"
                type="text"
                maxLength={120}
                value={form.contact}
                onChange={(e) => setForm((f) => ({ ...f, contact: e.target.value }))}
                placeholder="Nomor telepon atau akun media sosial"
                className="field-input"
              />
            </div>
            <div>
              <label
                htmlFor="vn-status"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Status
              </label>
              <Select
                id="vn-status"
                ariaLabel="Status"
                value={form.dealStatus}
                onChange={(val) => setForm((f) => ({ ...f, dealStatus: val }))}
                className="w-full"
                options={DEAL_STATUSES.map((s) => ({
                  value: s,
                  label: formatDealStatusLabel(s),
                }))}
              />
            </div>
          </div>

          <div>
            <label htmlFor="vn-pkg" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
              Rincian Paket
            </label>
            <textarea
              id="vn-pkg"
              rows={2}
              maxLength={500}
              value={form.packageDesc}
              onChange={(e) => setForm((f) => ({ ...f, packageDesc: e.target.value }))}
              placeholder="Durasi layanan, jumlah porsi, atau fasilitas"
              className="field-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <CurrencyInput
              id="vn-est"
              label="Perkiraan Harga"
              value={form.estimatedPrice}
              onChange={(v) => setForm((f) => ({ ...f, estimatedPrice: v }))}
            />
            <CurrencyInput
              id="vn-agreed"
              label="Harga Sepakat"
              value={form.agreedPrice}
              onChange={(v) => setForm((f) => ({ ...f, agreedPrice: v }))}
            />
            <CurrencyInput
              id="vn-dp"
              label="Uang Muka"
              value={form.deposit}
              onChange={(v) => setForm((f) => ({ ...f, deposit: v }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="vn-deadline"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Jatuh Tempo (Opsional)
              </label>
              <DateInput
                id="vn-deadline"
                value={form.paymentDeadline}
                onChange={(val) => setForm((f) => ({ ...f, paymentDeadline: val }))}
              />
            </div>
            <div>
              <label htmlFor="vn-notes" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Catatan Tambahan
              </label>
              <input
                id="vn-notes"
                type="text"
                maxLength={500}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Syarat pelunasan atau jadwal pertemuan"
                className="field-input"
              />
            </div>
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

      <OptionManagerModal
        open={manageCatOpen}
        onClose={() => setManageCatOpen(false)}
        title="Kelola Kategori Layanan"
        subtitle="Kategori layanan tersinkron dengan daftar kategori di Anggaran Nikah."
        inputLabel="Tambah Kategori Baru"
        inputPlaceholder="Contoh: Transportasi, WO, Dekorasi"
        items={state.budgetCategories.map((c) => {
          const budgetCount = state.budgetItems.filter((i) => i.categoryId === c.id).length;
          return {
            id: c.id,
            label: `${c.order}. ${c.label}`,
            meta: budgetCount > 0 ? `${budgetCount} rincian biaya di Anggaran Nikah` : undefined,
          };
        })}
        emptyMessage="Belum ada kategori layanan. Tambahkan kategori baru di atas."
        onAdd={async (label) => {
          const res = await addBudgetCategory(label);
          if (res.ok) {
            showToast(`Kategori "${res.added?.label ?? ''}" ditambahkan.`);
          }
          return res;
        }}
        onDelete={async (item) => {
          await deleteBudgetCategory(item.id);
          if (catFilter === item.id) {
            setCatFilter('Semua');
          }
          showToast(`Kategori "${item.label}" dihapus.`);
        }}
        deleteConfirmDescription={(item) =>
          item.meta
            ? `Kategori "${item.label}" beserta ${item.meta} akan dihapus.`
            : `Kategori "${item.label}" akan dihapus dari daftar kategori layanan dan Anggaran Nikah.`
        }
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus vendor?"
        description={`Vendor "${deleteTarget?.name ?? ''}" akan dihapus dari daftar.`}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteVendor(deleteTarget.id);
            showToast(`Vendor "${deleteTarget.name}" dihapus.`);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
