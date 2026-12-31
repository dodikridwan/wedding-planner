import React, { useMemo, useState } from 'react';
import { AlertCircle, ExternalLink, FolderPlus, Plus, Search, Trash2 } from 'lucide-react';
import { usePlanner } from '../../context/PlannerContext';
import {
  ItemStatus,
  SeserahanCategoryId,
  SeserahanCategoryMeta,
  SeserahanItem,
} from '../../types/planner';
import { computeSeserahanSummary, formatIDR } from '../../utils/calculations';
import { DonutChart } from '../ui/DonutChart';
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

const CHART_TOKENS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)',
];

interface SeserahanFormState {
  categoryId: SeserahanCategoryId;
  barang: string;
  brand: string;
  anggaran: number;
  realisasi: number;
  status: ItemStatus;
  keterangan: string;
}

const emptyForm = (
  categoryId: SeserahanCategoryId = 'perlengkapan-ibadah'
): SeserahanFormState => ({
  categoryId,
  barang: '',
  brand: '',
  anggaran: 0,
  realisasi: 0,
  status: 'Belum',
  keterangan: '',
});

function isSafeHttpUrl(val: string): boolean {
  try {
    const parsed = new URL(val.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const ListSeserahanModule: React.FC = () => {
  const {
    state,
    updateProfile,
    addSeserahanCategory,
    deleteSeserahanCategory,
    addSeserahanItem,
    updateSeserahanItem,
    deleteSeserahanItem,
    showToast,
  } = usePlanner();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | ItemStatus>('Semua');
  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [targetDraft, setTargetDraft] = useState(state.profile.seserahanBudget);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<SeserahanFormState>(
    emptyForm(state.seserahanCategories[0]?.id ?? 'perlengkapan-ibadah')
  );
  const [formError, setFormError] = useState<string | null>(null);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [catError, setCatError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<SeserahanItem | null>(null);
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<{
    meta: SeserahanCategoryMeta;
    itemCount: number;
  } | null>(null);

  const summary = useMemo(
    () =>
      computeSeserahanSummary(
        state.profile.seserahanBudget,
        state.seserahanItems,
        state.seserahanCategories
      ),
    [state.profile.seserahanBudget, state.seserahanItems, state.seserahanCategories]
  );

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summary.categories.map((cat) => {
      const items = cat.items.filter((i) => {
        const matchText =
          !q ||
          i.barang.toLowerCase().includes(q) ||
          i.brand.toLowerCase().includes(q) ||
          cat.label.toLowerCase().includes(q);
        const matchStatus = statusFilter === 'Semua' || i.status === statusFilter;
        return matchText && matchStatus;
      });
      return { ...cat, filteredItems: items };
    });
  }, [summary.categories, search, statusFilter]);

  const openAdd = (categoryId?: SeserahanCategoryId) => {
    const fallbackCat = categoryId ?? state.seserahanCategories[0]?.id ?? '';
    if (!fallbackCat) {
      setNewCategoryName('');
      setCatError(null);
      setCatModalOpen(true);
      showToast('Tambahkan kategori seserahan terlebih dahulu.');
      return;
    }
    setEditingId(null);
    setForm(emptyForm(fallbackCat));
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: SeserahanItem) => {
    setEditingId(item.id);
    setForm({
      categoryId: item.categoryId,
      barang: item.barang,
      brand: item.brand,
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
    if (!form.barang.trim()) {
      setFormError('Nama barang seserahan wajib diisi.');
      return;
    }
    const payload = {
      ...form,
      barang: form.barang.trim(),
      brand: form.brand.trim(),
      keterangan: form.keterangan.trim(),
    };
    if (editingId) {
      await updateSeserahanItem(editingId, payload);
      showToast(`Seserahan "${payload.barang}" diperbarui.`);
    } else {
      await addSeserahanItem(payload);
      showToast(`"${payload.barang}" ditambahkan ke seserahan.`);
    }
    setModalOpen(false);
  };

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({ seserahanBudget: targetDraft });
    setTargetModalOpen(false);
    showToast('Target anggaran seserahan disimpan.');
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteSeserahanItem(deleteTarget.id);
    showToast(`"${deleteTarget.barang}" dihapus.`);
    setDeleteTarget(null);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await addSeserahanCategory(newCategoryName);
    if (!res.ok) {
      setCatError(res.error ?? 'Gagal menambahkan kategori.');
      return;
    }
    setCatModalOpen(false);
    setNewCategoryName('');
    setCatError(null);
    showToast(`Kategori "${res.added?.label ?? ''}" ditambahkan.`);
  };

  const handleConfirmDeleteCategory = async () => {
    if (!deleteCategoryTarget) return;
    const { meta } = deleteCategoryTarget;
    await deleteSeserahanCategory(meta.id);
    showToast(`Kategori "${meta.label}" dihapus.`);
    setDeleteCategoryTarget(null);
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <section aria-label="Ringkasan anggaran seserahan" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label="Target Anggaran"
          value={formatIDR(summary.budgetSeserahan)}
          action={
            <button
              type="button"
              onClick={() => {
                setTargetDraft(state.profile.seserahanBudget);
                setTargetModalOpen(true);
              }}
              className="text-xs link-accent whitespace-nowrap"
            >
              Ubah target
            </button>
          }
          sublabel={
            <>
              Perkiraan barang:{' '}
              <span className="idr-num text-[var(--ink)]">{formatIDR(summary.totalAnggaranItems)}</span>
            </>
          }
        />

        <StatCard
          label="Total Biaya"
          value={
            <span data-testid="seserahan-realisasi-value">{formatIDR(summary.totalRealisasi)}</span>
          }
          sublabel={`${summary.doneCount} dari ${summary.totalCount} barang sudah dibeli`}
        />

        <StatCard
          label="Sisa Anggaran"
          tone={summary.isOverBudget ? 'danger' : 'success'}
          value={<span data-testid="seserahan-sisa-value">{formatIDR(summary.sisaBudget)}</span>}
          action={
            summary.isOverBudget ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--status-danger)]">
                <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                Melebihi target
              </span>
            ) : undefined
          }
          sublabel="Selisih target terhadap total biaya"
        />
      </section>

      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari barang atau merek..."
            aria-label="Cari barang seserahan"
            className="field-input pl-9"
          />
        </div>

        <div className="flex items-center gap-2.5 flex-wrap justify-between sm:justify-end">
          <div
            role="group"
            aria-label="Filter status seserahan"
            className="inline-flex items-center p-1 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-lg"
          >
            {(['Semua', ...ITEM_STATUS_OPTIONS] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {st === 'Semua' ? 'Semua' : formatItemStatusLabel(st)}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setNewCategoryName('');
                setCatError(null);
                setCatModalOpen(true);
              }}
              className="btn-secondary"
            >
              <FolderPlus className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              Kategori
            </button>

            <button type="button" onClick={() => openAdd()} className="btn-primary">
              <Plus className="w-4 h-4" aria-hidden="true" />
              Tambah Barang
            </button>
          </div>
        </div>
      </section>

      <div className="space-y-5">
        {state.seserahanCategories.length === 0 ? (
          <EmptyState
            title="Belum ada kategori seserahan"
            description="Tambahkan sub-menu kategori seserahan seperti Perlengkapan Ibadah, Busana, atau Sepatu & Tas."
            actionLabel="Tambah Kategori"
            onAction={() => {
              setNewCategoryName('');
              setCatError(null);
              setCatModalOpen(true);
            }}
          />
        ) : (
        filteredCategories.map((cat) => {
          const meta = state.seserahanCategories.find((m) => m.id === cat.categoryId);
          const chartSlices = cat.items
            .filter((i) => (i.realisasi > 0 ? i.realisasi : i.anggaran) > 0)
            .map((i, idx) => ({
              label: i.barang,
              value: i.realisasi > 0 ? i.realisasi : i.anggaran,
              color: CHART_TOKENS[idx % CHART_TOKENS.length],
            }));

          return (
            <section
              key={cat.categoryId}
              aria-label={`Kategori seserahan ${cat.label}`}
              className="surface-card overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-[var(--surface-subtle)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-md bg-[var(--surface)] border border-[var(--border-strong)] text-[var(--accent)] text-xs font-mono font-semibold flex items-center justify-center shrink-0">
                    {cat.order}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--ink)]">{cat.label}</h3>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {cat.items.length} barang · Total Biaya{' '}
                      <span className="idr-num text-[var(--ink)] font-medium">
                        {formatIDR(cat.totalRealisasi)}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openAdd(cat.categoryId)}
                    aria-label={`Tambah barang ke ${cat.label}`}
                    className="btn-secondary min-h-[44px] sm:min-h-[34px] px-3 py-1.5 text-xs"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                    Tambah
                  </button>
                  {meta && (
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteCategoryTarget({ meta, itemCount: cat.items.length })
                      }
                      aria-label={`Hapus kategori ${cat.label}`}
                      title={`Hapus kategori ${cat.label}`}
                      className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--status-danger)] hover:border-[var(--status-danger-border)] hover:bg-[var(--status-danger-bg)] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {cat.filteredItems.length === 0 ? (
                <div className="px-5 py-6 text-sm text-[var(--ink-muted)]">
                  Belum ada barang di kategori {cat.label}.
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-12">
                  <div className="xl:col-span-8 xl:border-r border-[var(--border)]">
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--border)] text-xs font-semibold text-[var(--ink-muted)]">
                            <th className="py-2.5 px-5">Barang</th>
                            <th className="py-2.5 px-3">Merek</th>
                            <th className="py-2.5 px-3 text-right">Perkiraan</th>
                            <th className="py-2.5 px-3 text-right">Total Biaya</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3">Keterangan</th>
                            <th className="py-2.5 px-4 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)] text-sm">
                          {cat.filteredItems.map((item) => (
                            <tr
                              key={item.id}
                              className="hover:bg-[var(--surface-subtle)] transition-colors"
                            >
                              <td className="py-3 px-5 font-medium text-[var(--ink)]">
                                {item.barang}
                              </td>
                              <td className="py-3 px-3 text-xs text-[var(--ink-muted)]">
                                {item.brand || '-'}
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
                                  ariaLabel={`Status ${item.barang}`}
                                  onChange={(status) =>
                                    void updateSeserahanItem(item.id, { status })
                                  }
                                />
                              </td>
                              <td className="py-3 px-3 text-xs max-w-[160px] truncate">
                                {item.keterangan ? (
                                  isSafeHttpUrl(item.keterangan) ? (
                                    <a
                                      href={item.keterangan}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 link-accent"
                                    >
                                      Tautan produk
                                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                    </a>
                                  ) : (
                                    <span className="text-[var(--ink-muted)]">
                                      {item.keterangan}
                                    </span>
                                  )
                                ) : (
                                  <span className="text-[var(--ink-muted)]">-</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <ActionButtons
                                  itemLabel={item.barang}
                                  onEdit={() => openEdit(item)}
                                  onDelete={() => setDeleteTarget(item)}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-[var(--surface-subtle)] border-t border-[var(--border)] text-xs font-semibold">
                            <td colSpan={2} className="py-2.5 px-5 text-[var(--ink)]">
                              Total
                            </td>
                            <td className="py-2.5 px-3 text-right idr-num text-[var(--ink-muted)]">
                              {formatIDR(cat.totalAnggaran)}
                            </td>
                            <td className="py-2.5 px-3 text-right idr-num text-[var(--ink)]">
                              {formatIDR(cat.totalRealisasi)}
                            </td>
                            <td colSpan={3} />
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    <div className="md:hidden divide-y divide-[var(--border)]">
                      {cat.filteredItems.map((item) => (
                        <div key={item.id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[var(--ink)]">{item.barang}</p>
                              <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-[var(--ink-muted)]">
                                <span>{item.brand || 'Tanpa merek'}</span>
                                <span aria-hidden="true">·</span>
                                <StatusBadge status={item.status} />
                              </div>
                            </div>
                            <ActionButtons
                              itemLabel={item.barang}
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
                  </div>

                  <div className="xl:col-span-4 p-5 bg-[var(--surface-subtle)] border-t xl:border-t-0 border-[var(--border)] flex flex-col justify-center">
                    <p className="text-xs font-semibold text-[var(--ink-muted)] mb-4">
                      Proporsi Biaya · {cat.label}
                    </p>
                    {chartSlices.length > 0 ? (
                      <DonutChart
                        slices={chartSlices}
                        size={116}
                        thickness={18}
                        centerLabel={`${cat.items.length}`}
                        centerSublabel="barang"
                        ariaLabel={`Grafik proporsi biaya kategori ${cat.label}`}
                      />
                    ) : (
                      <p className="text-xs text-[var(--ink-muted)]">
                        Isi perkiraan atau total biaya untuk melihat pembagian biaya.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          );
        })
        )}
      </div>

      <Modal
        open={targetModalOpen}
        onClose={() => setTargetModalOpen(false)}
        title="Target Anggaran Seserahan"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveTarget} className="space-y-5">
          <CurrencyInput
            id="seserahan-budget-target"
            label="Target Anggaran (Rp)"
            value={targetDraft}
            onChange={setTargetDraft}
            placeholder="10.000.000"
          />
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setTargetModalOpen(false)}
              className="btn-secondary"
            >
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Simpan
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Ubah Barang Seserahan' : 'Tambah Barang Seserahan'}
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
              <label htmlFor="sr-cat" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Kategori
              </label>
              <Select
                id="sr-cat"
                ariaLabel="Kategori"
                value={form.categoryId}
                onChange={(val) => setForm((f) => ({ ...f, categoryId: val }))}
                className="w-full"
                options={state.seserahanCategories.map((c) => ({
                  value: c.id,
                  label: `${c.order}. ${c.label}`,
                }))}
              />
            </div>
            <div>
              <label
                htmlFor="sr-status"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Status
              </label>
              <Select
                id="sr-status"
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
            <div>
              <label
                htmlFor="sr-barang"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Nama Barang <span className="text-[var(--status-danger)]">*</span>
              </label>
              <input
                id="sr-barang"
                type="text"
                required
                maxLength={160}
                value={form.barang}
                onChange={(e) => setForm((f) => ({ ...f, barang: e.target.value }))}
                placeholder="Misal: Sajadah, Mukena, Parfum"
                className="field-input"
              />
            </div>
            <div>
              <label
                htmlFor="sr-brand"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Merek
              </label>
              <input
                id="sr-brand"
                type="text"
                maxLength={120}
                value={form.brand}
                onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                placeholder="Nama merek atau toko"
                className="field-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <CurrencyInput
              id="sr-anggaran"
              label="Perkiraan Harga"
              value={form.anggaran}
              onChange={(v) => setForm((f) => ({ ...f, anggaran: v }))}
            />
            <CurrencyInput
              id="sr-realisasi"
              label="Total Biaya"
              value={form.realisasi}
              onChange={(v) => setForm((f) => ({ ...f, realisasi: v }))}
            />
          </div>

          <div>
            <label htmlFor="sr-ket" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
              Keterangan atau Tautan Produk
            </label>
            <input
              id="sr-ket"
              type="text"
              maxLength={500}
              value={form.keterangan}
              onChange={(e) => setForm((f) => ({ ...f, keterangan: e.target.value }))}
              placeholder="Tautan toko daring atau catatan ukuran"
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

      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Tambah Kategori Seserahan"
        subtitle="Tambahkan sub-menu kategori seserahan sesuai kebutuhan pasangan."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddCategory} className="space-y-4">
          {catError && (
            <p
              role="alert"
              className="text-xs text-[var(--status-danger)] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] rounded-lg px-3 py-2"
            >
              {catError}
            </p>
          )}
          <div>
            <label
              htmlFor="sr-new-cat"
              className="block text-xs font-medium text-[var(--ink)] mb-1.5"
            >
              Nama Kategori <span className="text-[var(--status-danger)]">*</span>
            </label>
            <input
              id="sr-new-cat"
              type="text"
              required
              maxLength={60}
              value={newCategoryName}
              onChange={(e) => {
                setNewCategoryName(e.target.value);
                if (catError) setCatError(null);
              }}
              placeholder="Misal: Sepatu & Tas, Make Up, Jam Tangan"
              className="field-input"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="btn-secondary"
            >
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Tambah Kategori
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus barang seserahan?"
        description={`"${deleteTarget?.barang ?? ''}" akan dihapus dari daftar seserahan.`}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteCategoryTarget)}
        title={`Hapus kategori "${deleteCategoryTarget?.meta.label ?? ''}"?`}
        description={
          deleteCategoryTarget && deleteCategoryTarget.itemCount > 0
            ? `Kategori "${deleteCategoryTarget.meta.label}" beserta ${deleteCategoryTarget.itemCount} barang di dalamnya akan dihapus. Anda bisa menambahkan kategori baru kapan saja.`
            : `Kategori "${deleteCategoryTarget?.meta.label ?? ''}" akan dihapus dari daftar seserahan.`
        }
        onConfirm={() => void handleConfirmDeleteCategory()}
        onCancel={() => setDeleteCategoryTarget(null)}
      />
    </div>
  );
};
