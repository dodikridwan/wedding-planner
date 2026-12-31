import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, FolderPlus, Plus, Search, Trash2 } from 'lucide-react';
import { usePlanner } from '../../context/PlannerContext';
import { BudgetCategoryId, BudgetCategoryMeta, BudgetItem, ItemStatus } from '../../types/planner';
import {
  computeBudgetItemBalance,
  computeBudgetSummary,
  formatDateID,
  formatIDR,
} from '../../utils/calculations';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { CurrencyInput } from '../ui/CurrencyInput';
import { DateInput } from '../ui/DateInput';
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

interface BudgetFormState {
  categoryId: BudgetCategoryId;
  name: string;
  status: ItemStatus;
  budget: number;
  realisasi: number;
  dpLunas: number;
  deadline: string;
  notes: string;
}

const emptyForm = (categoryId: BudgetCategoryId = 'tempat'): BudgetFormState => ({
  categoryId,
  name: '',
  status: 'Belum',
  budget: 0,
  realisasi: 0,
  dpLunas: 0,
  deadline: '',
  notes: '',
});

export const BudgetWeddingModule: React.FC = () => {
  const {
    state,
    updateProfile,
    addBudgetCategory,
    deleteBudgetCategory,
    addBudgetItem,
    updateBudgetItem,
    deleteBudgetItem,
    showToast,
  } = usePlanner();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | ItemStatus>('Semua');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | BudgetCategoryId>('Semua');
  const [sortBy, setSortBy] = useState<'default' | 'realisasi-desc' | 'deadline-asc'>('default');

  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [targetDraft, setTargetDraft] = useState(state.profile.weddingBudget);

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BudgetFormState>(
    emptyForm(state.budgetCategories[0]?.id ?? 'tempat')
  );
  const [formError, setFormError] = useState<string | null>(null);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [catError, setCatError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<BudgetItem | null>(null);
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<{
    meta: BudgetCategoryMeta;
    itemCount: number;
  } | null>(null);

  const activeCategoryFilter = useMemo(() => {
    if (categoryFilter === 'Semua') return 'Semua';
    return state.budgetCategories.some((c) => c.id === categoryFilter) ? categoryFilter : 'Semua';
  }, [categoryFilter, state.budgetCategories]);

  const summary = useMemo(
    () =>
      computeBudgetSummary(
        state.profile.weddingBudget,
        state.budgetItems,
        state.budgetCategories
      ),
    [state.profile.weddingBudget, state.budgetItems, state.budgetCategories]
  );

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summary.categories
      .filter((cat) => activeCategoryFilter === 'Semua' || cat.categoryId === activeCategoryFilter)
      .map((cat) => {
        let items = cat.items.filter((item) => {
          const matchesSearch =
            !q ||
            item.name.toLowerCase().includes(q) ||
            item.notes.toLowerCase().includes(q) ||
            cat.label.toLowerCase().includes(q);
          const matchesStatus = statusFilter === 'Semua' || item.status === statusFilter;
          return matchesSearch && matchesStatus;
        });

        if (sortBy === 'realisasi-desc') {
          items = [...items].sort((a, b) => b.realisasi - a.realisasi);
        } else if (sortBy === 'deadline-asc') {
          items = [...items].sort((a, b) =>
            (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31')
          );
        }
        return { ...cat, filteredItems: items };
      })
      .filter((cat) => {
        if (!q && statusFilter === 'Semua') {
          return true;
        }
        return cat.filteredItems.length > 0;
      });
  }, [summary.categories, search, statusFilter, activeCategoryFilter, sortBy]);

  const openAddModal = (categoryId?: BudgetCategoryId, suggestedName = '') => {
    const fallbackCat = categoryId ?? state.budgetCategories[0]?.id ?? '';
    if (!fallbackCat) {
      setCatError(null);
      setNewCategoryName('');
      setCatModalOpen(true);
      showToast('Tambahkan kategori anggaran terlebih dahulu.');
      return;
    }
    setEditingId(null);
    setForm({ ...emptyForm(fallbackCat), name: suggestedName });
    setFormError(null);
    setItemModalOpen(true);
  };

  const openEditModal = (item: BudgetItem) => {
    setEditingId(item.id);
    setForm({
      categoryId: item.categoryId,
      name: item.name,
      status: item.status,
      budget: item.budget,
      realisasi: item.realisasi,
      dpLunas: item.dpLunas,
      deadline: item.deadline,
      notes: item.notes,
    });
    setFormError(null);
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Nama rincian biaya wajib diisi.');
      return;
    }
    const payload = {
      categoryId: form.categoryId,
      name: form.name.trim(),
      status: form.status,
      budget: form.budget,
      realisasi: form.realisasi,
      dpLunas: form.dpLunas,
      deadline: form.deadline,
      notes: form.notes.trim(),
    };
    if (editingId) {
      await updateBudgetItem(editingId, payload);
      showToast(`Rincian "${payload.name}" diperbarui.`);
    } else {
      await addBudgetItem(payload);
      showToast(`Rincian "${payload.name}" ditambahkan.`);
    }
    setItemModalOpen(false);
  };

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({ weddingBudget: targetDraft });
    setTargetModalOpen(false);
    showToast('Target anggaran nikah disimpan.');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteBudgetItem(deleteTarget.id);
    showToast(`Rincian "${deleteTarget.name}" dihapus.`);
    setDeleteTarget(null);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await addBudgetCategory(newCategoryName);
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
    await deleteBudgetCategory(meta.id);
    if (categoryFilter === meta.id) {
      setCategoryFilter('Semua');
    }
    showToast(`Kategori "${meta.label}" dihapus.`);
    setDeleteCategoryTarget(null);
  };

  const activeCategoryMeta = state.budgetCategories.find((c) => c.id === form.categoryId);

  return (
    <div className="space-y-6 sm:space-y-8">
      <section aria-label="Ringkasan anggaran nikah" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          label="Target Anggaran"
          value={<span data-testid="budget-target-value">{formatIDR(summary.anggaranWedding)}</span>}
          action={
            <button
              type="button"
              onClick={() => {
                setTargetDraft(state.profile.weddingBudget);
                setTargetModalOpen(true);
              }}
              className="text-xs link-accent whitespace-nowrap"
            >
              Ubah target
            </button>
          }
          sublabel={
            <>
              Total perkiraan:{' '}
              <span className="idr-num text-[var(--ink)]">{formatIDR(summary.totalBudgetItems)}</span>
            </>
          }
        />

        <StatCard
          label="Total Biaya"
          value={
            <span data-testid="budget-realisasi-value">{formatIDR(summary.totalRealisasi)}</span>
          }
          sublabel={
            <>
              Sudah dibayar:{' '}
              <span className="idr-num font-medium text-[var(--status-success)]">
                {formatIDR(summary.totalDpLunas)}
              </span>
            </>
          }
        />

        <StatCard
          label="Sisa Anggaran"
          tone={summary.isOverBudget ? 'danger' : 'success'}
          value={<span data-testid="budget-sisa-value">{formatIDR(summary.sisaAnggaran)}</span>}
          action={
            summary.isOverBudget ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--status-danger)]">
                <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                Melebihi target
              </span>
            ) : undefined
          }
          sublabel={
            <>
              Sisa pembayaran:{' '}
              <span className="idr-num text-[var(--ink)]">
                {formatIDR(summary.totalSisaPembayaran)}
              </span>
            </>
          }
        />
      </section>

      <section className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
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
              placeholder="Cari rincian biaya atau catatan..."
              aria-label="Cari rincian biaya"
              className="field-input pl-9"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
            <Select
              ariaLabel="Filter kategori anggaran"
              value={activeCategoryFilter}
              onChange={(val) => setCategoryFilter(val as 'Semua' | BudgetCategoryId)}
              className="w-full sm:w-auto text-xs font-medium min-w-0 sm:min-w-[168px]"
              menuMinWidth={220}
              options={[
                { value: 'Semua', label: 'Semua kategori' },
                ...state.budgetCategories.map((c) => ({
                  value: c.id,
                  label: `${c.order}. ${c.label}`,
                })),
              ]}
            />

            <Select
              ariaLabel="Urutkan rincian biaya"
              value={sortBy}
              onChange={(val) =>
                setSortBy(val as 'default' | 'realisasi-desc' | 'deadline-asc')
              }
              className="w-full sm:w-auto text-xs font-medium min-w-0 sm:min-w-[164px]"
              menuMinWidth={200}
              options={[
                { value: 'default', label: 'Urutan kategori' },
                { value: 'realisasi-desc', label: 'Total biaya tertinggi' },
                { value: 'deadline-asc', label: 'Jatuh tempo terdekat' },
              ]}
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between 2xl:justify-end gap-2.5">
          <div
            role="group"
            aria-label="Filter status anggaran"
            className="grid grid-cols-4 sm:inline-flex items-center p-1 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-lg w-full sm:w-auto"
          >
            {(['Semua', ...ITEM_STATUS_OPTIONS] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[44px] sm:min-h-0 px-2.5 py-2 sm:py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap text-center ${
                  statusFilter === st
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {st === 'Semua' ? 'Semua' : formatItemStatusLabel(st)}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setNewCategoryName('');
                setCatError(null);
                setCatModalOpen(true);
              }}
              className="btn-secondary flex-1 sm:flex-none shrink-0"
            >
              <FolderPlus className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              Kategori
            </button>

            <button
              type="button"
              onClick={() =>
                openAddModal(
                  activeCategoryFilter === 'Semua'
                    ? state.budgetCategories[0]?.id
                    : activeCategoryFilter
                )
              }
              className="btn-primary flex-1 sm:flex-none shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Tambah Rincian
            </button>
          </div>
        </div>
      </section>

      <div className="space-y-5">
        {state.budgetCategories.length === 0 ? (
          <EmptyState
            title="Belum ada kategori anggaran"
            description="Tambahkan kategori anggaran seperti Tempat, MUA, Makanan, atau kategori khusus sesuai kebutuhan Anda."
            actionLabel="Tambah Kategori"
            onAction={() => {
              setNewCategoryName('');
              setCatError(null);
              setCatModalOpen(true);
            }}
          />
        ) : filteredCategories.length === 0 ? (
          <EmptyState
            title="Tidak ada rincian biaya yang cocok"
            description="Ubah kata kunci pencarian atau filter status untuk melihat rincian lainnya."
            actionLabel="Atur Ulang Filter"
            onAction={() => {
              setSearch('');
              setStatusFilter('Semua');
              setCategoryFilter('Semua');
            }}
          />
        ) : (
          filteredCategories.map((cat) => {
            const meta = state.budgetCategories.find((m) => m.id === cat.categoryId);
            const missingSuggestions = (meta?.defaultSubItems ?? []).filter(
              (sub) => !cat.items.some((i) => i.name.toLowerCase() === sub.toLowerCase())
            );

            return (
              <section
                key={cat.categoryId}
                aria-label={`Kategori ${cat.label}`}
                className="surface-card overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-[var(--surface-subtle)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      disabled={cat.items.length === 0}
                      onClick={() => {
                        const targetStatus: ItemStatus = cat.allDone ? 'Belum' : 'Done';
                        cat.items.forEach((item) => {
                          if (item.status !== targetStatus) {
                            void updateBudgetItem(item.id, { status: targetStatus });
                          }
                        });
                        showToast(
                          targetStatus === 'Done'
                            ? `Semua rincian di ${cat.label} ditandai selesai.`
                            : `Status rincian di ${cat.label} dikembalikan ke belum.`
                        );
                      }}
                      aria-label={
                        cat.items.length === 0
                          ? `Kategori ${cat.order} ${cat.label}`
                          : cat.allDone
                          ? `Batalkan selesai semua rincian ${cat.label}`
                          : `Tandai selesai semua rincian ${cat.label}`
                      }
                      className={`w-7 h-7 rounded-md flex items-center justify-center text-xs font-mono font-semibold shrink-0 transition-colors ${
                        cat.allDone
                          ? 'bg-[var(--status-success)] text-[var(--surface)]'
                          : 'bg-[var(--surface)] text-[var(--accent)] border border-[var(--border-strong)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-on-soft)] disabled:opacity-70 disabled:cursor-default'
                      }`}
                    >
                      {cat.allDone ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : cat.order}
                    </button>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[var(--ink)]">{cat.label}</h3>
                      <p className="text-xs text-[var(--ink-muted)]">
                        {cat.items.length} rincian · {cat.doneCount} selesai · Total Biaya{' '}
                        <span className="idr-num text-[var(--ink)] font-medium">
                          {formatIDR(cat.totalRealisasi)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openAddModal(cat.categoryId)}
                      aria-label={`Tambah rincian biaya ke ${cat.label}`}
                      className="btn-secondary min-h-[44px] sm:min-h-[34px] px-3 py-1.5 text-xs"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                      Tambah di {cat.label}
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
                  <div className="px-5 py-6">
                    <p className="text-sm text-[var(--ink-muted)]">
                      Belum ada rincian biaya di kategori {cat.label}.
                    </p>
                    {missingSuggestions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 mt-3">
                        <span className="text-xs text-[var(--ink-muted)]">Tambahkan cepat:</span>
                        {missingSuggestions.map((sub) => (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => openAddModal(cat.categoryId, sub)}
                            className="min-h-[44px] sm:min-h-0 text-xs font-medium px-3 sm:px-2.5 py-2 sm:py-1 rounded-md bg-[var(--surface-subtle)] text-[var(--accent)] border border-[var(--border)] hover:border-[var(--accent)] transition-colors"
                          >
                            + {sub}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--border)] text-xs font-semibold text-[var(--ink-muted)]">
                            <th className="py-2.5 px-5">Rincian Biaya</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3 text-right">Perkiraan</th>
                            <th className="py-2.5 px-3 text-right">Total Biaya</th>
                            <th className="py-2.5 px-3 text-right">Sudah Dibayar</th>
                            <th className="py-2.5 px-3 text-right">Sisa Bayar</th>
                            <th className="py-2.5 px-3">Jatuh Tempo</th>
                            <th className="py-2.5 px-5 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)] text-sm">
                          {cat.filteredItems.map((item) => {
                            const balance = computeBudgetItemBalance(item.realisasi, item.dpLunas);
                            return (
                              <tr
                                key={item.id}
                                className="hover:bg-[var(--surface-subtle)] transition-colors"
                              >
                                <td className="py-3 px-5">
                                  <div className="font-medium text-[var(--ink)]">{item.name}</div>
                                  {item.notes && (
                                    <div className="text-xs text-[var(--ink-muted)] mt-0.5 line-clamp-1">
                                      {item.notes}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-3">
                                  <StatusSelect
                                    value={item.status}
                                    ariaLabel={`Status untuk ${item.name}`}
                                    onChange={(status) => void updateBudgetItem(item.id, { status })}
                                  />
                                </td>
                                <td className="py-3 px-3 text-right idr-num text-xs text-[var(--ink-muted)]">
                                  {formatIDR(item.budget)}
                                </td>
                                <td className="py-3 px-3 text-right idr-num text-xs font-medium text-[var(--ink)]">
                                  {formatIDR(item.realisasi)}
                                </td>
                                <td className="py-3 px-3 text-right idr-num text-xs text-[var(--status-success)]">
                                  {formatIDR(item.dpLunas)}
                                </td>
                                <td className="py-3 px-3 text-right idr-num text-xs font-medium">
                                  {balance.state === 'lunas' ? (
                                    <span className="text-[var(--status-success)]">Lunas</span>
                                  ) : balance.state === 'sisa' ? (
                                    <span className="text-[var(--status-warning)]">
                                      {balance.label}
                                    </span>
                                  ) : (
                                    <span className="text-[var(--ink-muted)]">-</span>
                                  )}
                                </td>
                                <td className="py-3 px-3 text-xs text-[var(--ink-muted)] whitespace-nowrap">
                                  {item.deadline ? formatDateID(item.deadline) : '-'}
                                </td>
                                <td className="py-3 px-5 text-right whitespace-nowrap">
                                  <ActionButtons
                                    itemLabel={item.name}
                                    onEdit={() => openEditModal(item)}
                                    onDelete={() => setDeleteTarget(item)}
                                  />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-[var(--surface-subtle)] border-t border-[var(--border)] text-xs font-semibold">
                            <td colSpan={2} className="py-2.5 px-5 text-[var(--ink)]">
                              Total {cat.label}
                            </td>
                            <td className="py-2.5 px-3 text-right idr-num text-[var(--ink-muted)]">
                              {formatIDR(cat.totalBudget)}
                            </td>
                            <td className="py-2.5 px-3 text-right idr-num text-[var(--ink)]">
                              {formatIDR(cat.totalRealisasi)}
                            </td>
                            <td className="py-2.5 px-3 text-right idr-num text-[var(--status-success)]">
                              {formatIDR(cat.totalDpLunas)}
                            </td>
                            <td className="py-2.5 px-3 text-right idr-num text-[var(--status-warning)]">
                              {cat.totalSisaPembayaran > 0
                                ? `Sisa ${formatIDR(cat.totalSisaPembayaran)}`
                                : cat.totalRealisasi > 0
                                ? 'Lunas'
                                : '-'}
                            </td>
                            <td colSpan={2} />
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    <div className="md:hidden divide-y divide-[var(--border)]">
                      {cat.filteredItems.map((item) => {
                        const balance = computeBudgetItemBalance(item.realisasi, item.dpLunas);
                        return (
                          <div key={item.id} className="p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[var(--ink)]">{item.name}</p>
                                <div className="flex items-center gap-2 mt-1 flex-wrap">
                                  <StatusBadge status={item.status} />
                                  {item.deadline && (
                                    <span className="text-xs text-[var(--ink-muted)]">
                                      · {formatDateID(item.deadline)}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <ActionButtons
                                itemLabel={item.name}
                                onEdit={() => openEditModal(item)}
                                onDelete={() => setDeleteTarget(item)}
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs pt-2.5 border-t border-[var(--border)]">
                              <div>
                                <span className="text-[var(--ink-muted)] block">Perkiraan</span>
                                <span className="idr-num text-[var(--ink)]">
                                  {formatIDR(item.budget)}
                                </span>
                              </div>
                              <div>
                                <span className="text-[var(--ink-muted)] block">Total Biaya</span>
                                <span className="idr-num font-semibold text-[var(--ink)]">
                                  {formatIDR(item.realisasi)}
                                </span>
                              </div>
                              <div>
                                <span className="text-[var(--ink-muted)] block">Sudah Dibayar</span>
                                <span className="idr-num text-[var(--status-success)]">
                                  {formatIDR(item.dpLunas)}
                                </span>
                              </div>
                              <div>
                                <span className="text-[var(--ink-muted)] block">Sisa Bayar</span>
                                <span
                                  className={`idr-num font-medium ${
                                    balance.state === 'lunas'
                                      ? 'text-[var(--status-success)]'
                                      : balance.state === 'sisa'
                                      ? 'text-[var(--status-warning)]'
                                      : 'text-[var(--ink-muted)]'
                                  }`}
                                >
                                  {balance.state === 'unpaid-empty' ? '-' : balance.label}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      <div className="px-4 py-3 bg-[var(--surface-subtle)] flex items-center justify-between text-xs font-semibold">
                        <span className="text-[var(--ink)]">Total {cat.label}</span>
                        <span className="idr-num text-[var(--ink)]">
                          {formatIDR(cat.totalRealisasi)}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </section>
            );
          })
        )}
      </div>

      <Modal
        open={targetModalOpen}
        onClose={() => setTargetModalOpen(false)}
        title="Target Anggaran Nikah"
        subtitle="Dipakai untuk menghitung sisa anggaran terhadap total biaya."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveTarget} className="space-y-5">
          <CurrencyInput
            id="wedding-budget-target"
            label="Target Anggaran (Rp)"
            value={targetDraft}
            onChange={setTargetDraft}
            placeholder="100.000.000"
          />
          <div className="flex items-center justify-end gap-2.5 pt-2">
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
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingId ? 'Ubah Rincian Biaya' : 'Tambah Rincian Biaya'}
        subtitle="Sisa pembayaran dihitung otomatis dari total biaya dikurangi jumlah terbayar."
      >
        <form onSubmit={handleSaveItem} className="space-y-4">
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
              <label htmlFor="bg-category" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Kategori
              </label>
              <Select
                id="bg-category"
                ariaLabel="Kategori"
                value={form.categoryId}
                onChange={(val) => setForm((f) => ({ ...f, categoryId: val }))}
                className="w-full"
                options={state.budgetCategories.map((c) => ({
                  value: c.id,
                  label: `${c.order}. ${c.label}`,
                }))}
              />
            </div>

            <div>
              <label htmlFor="bg-status" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Status
              </label>
              <Select
                id="bg-status"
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

          <div>
            <label htmlFor="bg-name" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
              Nama Rincian <span className="text-[var(--status-danger)]">*</span>
            </label>
            <input
              id="bg-name"
              type="text"
              required
              maxLength={160}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Misal: Gedung, Dekorasi, Katering"
              className="field-input"
            />
            {activeCategoryMeta && activeCategoryMeta.defaultSubItems.length > 0 && !editingId && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {activeCategoryMeta.defaultSubItems.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, name: sub }))}
                    className="text-xs font-medium text-[var(--accent)] bg-[var(--surface-subtle)] border border-[var(--border)] hover:border-[var(--accent)] px-2.5 py-0.5 rounded transition-colors"
                  >
                    {sub}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <CurrencyInput
              id="bg-budget"
              label="Perkiraan"
              value={form.budget}
              onChange={(v) => setForm((f) => ({ ...f, budget: v }))}
            />
            <CurrencyInput
              id="bg-realisasi"
              label="Total Biaya"
              value={form.realisasi}
              onChange={(v) => setForm((f) => ({ ...f, realisasi: v }))}
            />
            <CurrencyInput
              id="bg-dplunas"
              label="Sudah Dibayar"
              value={form.dpLunas}
              onChange={(v) => setForm((f) => ({ ...f, dpLunas: v }))}
            />
          </div>

          <div className="px-3.5 py-2.5 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-lg flex items-center justify-between text-xs">
            <span className="text-[var(--ink-muted)]">Sisa Pembayaran</span>
            <span className="idr-num font-semibold text-[var(--ink)]">
              {computeBudgetItemBalance(form.realisasi, form.dpLunas).label}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bg-deadline" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Jatuh Tempo
              </label>
              <DateInput
                id="bg-deadline"
                value={form.deadline}
                onChange={(val) => setForm((f) => ({ ...f, deadline: val }))}
              />
            </div>

            <div>
              <label htmlFor="bg-notes" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Catatan
              </label>
              <input
                id="bg-notes"
                type="text"
                maxLength={500}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Rincian paket atau keterangan tambahan"
                className="field-input"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={() => setItemModalOpen(false)}
              className="btn-secondary"
            >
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
        title="Tambah Kategori Anggaran"
        subtitle="Tambahkan sub-menu kategori baru sesuai kebutuhan acara Anda."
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
              htmlFor="bg-new-cat"
              className="block text-xs font-medium text-[var(--ink)] mb-1.5"
            >
              Nama Kategori <span className="text-[var(--status-danger)]">*</span>
            </label>
            <input
              id="bg-new-cat"
              type="text"
              required
              maxLength={60}
              value={newCategoryName}
              onChange={(e) => {
                setNewCategoryName(e.target.value);
                if (catError) setCatError(null);
              }}
              placeholder="Misal: Transportasi, Penginapan, Seragam Keluarga"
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
        title="Hapus rincian biaya?"
        description={`Rincian "${deleteTarget?.name ?? ''}" akan dihapus dan total biaya akan dihitung ulang.`}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteCategoryTarget)}
        title={`Hapus kategori "${deleteCategoryTarget?.meta.label ?? ''}"?`}
        description={
          deleteCategoryTarget && deleteCategoryTarget.itemCount > 0
            ? `Kategori "${deleteCategoryTarget.meta.label}" beserta ${deleteCategoryTarget.itemCount} rincian biaya di dalamnya akan dihapus. Anda bisa menambahkan kategori baru kapan saja.`
            : `Kategori "${deleteCategoryTarget?.meta.label ?? ''}" akan dihapus dari Anggaran Nikah.`
        }
        onConfirm={() => void handleConfirmDeleteCategory()}
        onCancel={() => setDeleteCategoryTarget(null)}
      />
    </div>
  );
};
