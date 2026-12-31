import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { usePlanner } from '../../context/PlannerContext';
import { ChecklistTask, PicRole, TaskPriority } from '../../types/planner';
import { formatDateID, formatPicLabel } from '../../utils/calculations';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { OptionManagerModal } from '../ui/OptionManagerModal';
import { DateInput } from '../ui/DateInput';
import { Select } from '../ui/Select';
import { ActionButtons, EmptyState } from '../ui/SharedPrimitives';

const PRIORITIES: TaskPriority[] = ['Tinggi', 'Sedang', 'Rendah'];
const PICS: PicRole[] = ['Bersama', 'CPW', 'CPP'];

interface TaskFormState {
  title: string;
  category: string;
  priority: TaskPriority;
  dueDate: string;
  pic: PicRole;
  completed: boolean;
  notes: string;
}

const emptyTask = (defaultCategory = 'Umum'): TaskFormState => ({
  title: '',
  category: defaultCategory,
  priority: 'Sedang',
  dueDate: '',
  pic: 'Bersama',
  completed: false,
  notes: '',
});

export const ChecklistNikahModule: React.FC = () => {
  const {
    state,
    addTaskCategory,
    deleteTaskCategory,
    addTask,
    updateTask,
    deleteTask,
    showToast,
  } = usePlanner();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | 'Aktif' | 'Selesai'>('Semua');
  const [priorityFilter, setPriorityFilter] = useState<'Semua' | TaskPriority>('Semua');

  const [modalOpen, setModalOpen] = useState(false);
  const [manageCatOpen, setManageCatOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TaskFormState>(
    emptyTask(state.taskCategories[0] ?? 'Umum')
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChecklistTask | null>(null);

  const completedCount = state.tasks.filter((t) => t.completed).length;
  const totalCount = state.tasks.length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.tasks
      .filter((t) => {
        const matchText =
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q);
        const matchStatus =
          statusFilter === 'Semua' || (statusFilter === 'Selesai' ? t.completed : !t.completed);
        const matchPriority = priorityFilter === 'Semua' || t.priority === priorityFilter;
        return matchText && matchStatus && matchPriority;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
      });
  }, [state.tasks, search, statusFilter, priorityFilter]);

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyTask(state.taskCategories[0] ?? 'Umum'));
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (task: ChecklistTask) => {
    setEditingId(task.id);
    setForm({
      title: task.title,
      category: task.category,
      priority: task.priority,
      dueDate: task.dueDate,
      pic: task.pic,
      completed: task.completed,
      notes: task.notes,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError('Nama tugas wajib diisi.');
      return;
    }
    const payload = {
      ...form,
      title: form.title.trim(),
      category: form.category.trim() || state.taskCategories[0] || 'Umum',
      notes: form.notes.trim(),
    };
    if (editingId) {
      await updateTask(editingId, payload);
      showToast('Tugas diperbarui.');
    } else {
      await addTask(payload);
      showToast('Tugas ditambahkan.');
    }
    setModalOpen(false);
  };

  const categoryChoices = useMemo(() => {
    const set = new Set(state.taskCategories);
    if (form.category && !set.has(form.category)) {
      set.add(form.category);
    }
    if (set.size === 0) {
      set.add('Umum');
    }
    return Array.from(set);
  }, [state.taskCategories, form.category]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-medium text-[var(--ink-muted)]">Progres Tugas</span>
          <p className="text-2xl font-semibold idr-num text-[var(--ink)]">
            {percent}%{' '}
            <span className="text-sm font-sans font-normal text-[var(--ink-muted)]">
              ({completedCount} dari {totalCount} selesai)
            </span>
          </p>
        </div>
        <div className="w-full sm:w-64">
          <div className="progress-track h-2">
            <div className="progress-fill" style={{ width: `${percent}%` }} />
          </div>
        </div>
      </section>

      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari tugas persiapan..."
              aria-label="Cari tugas"
              className="field-input pl-9"
            />
          </div>

          <Select
            ariaLabel="Filter prioritas"
            value={priorityFilter}
            onChange={(val) => setPriorityFilter(val as 'Semua' | TaskPriority)}
            className="w-full sm:w-auto text-xs font-medium sm:min-w-[152px]"
            menuMinWidth={175}
            options={[
              { value: 'Semua', label: 'Semua prioritas' },
              ...PRIORITIES.map((p) => ({ value: p, label: `Prioritas ${p}` })),
            ]}
          />
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5 flex-wrap">
          <div
            role="group"
            aria-label="Filter status tugas"
            className="inline-flex items-center p-1 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-lg"
          >
            {(['Semua', 'Aktif', 'Selesai'] as const).map((st) => (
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
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setManageCatOpen(true)}
              className="btn-secondary shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              Kelola Kategori
            </button>

            <button type="button" onClick={openAdd} className="btn-primary shrink-0">
              <Plus className="w-4 h-4" aria-hidden="true" />
              Tambah Tugas
            </button>
          </div>
        </div>
      </section>

      {filteredTasks.length === 0 ? (
        <EmptyState
          title={state.tasks.length === 0 ? 'Belum ada tugas' : 'Tidak ada tugas yang cocok'}
          description={
            state.tasks.length === 0
              ? 'Catat tugas persiapan nikah beserta prioritas, penanggung jawab, dan batas waktunya.'
              : 'Ubah kata kunci pencarian atau filter status untuk melihat tugas lainnya.'
          }
          actionLabel={state.tasks.length === 0 ? 'Tambah Tugas' : 'Atur Ulang Filter'}
          onAction={
            state.tasks.length === 0
              ? openAdd
              : () => {
                  setSearch('');
                  setStatusFilter('Semua');
                  setPriorityFilter('Semua');
                }
          }
        />
      ) : (
        <section className="surface-card overflow-hidden">
          <ul className="divide-y divide-[var(--border)]">
            {filteredTasks.map((task) => (
              <li
                key={task.id}
                className="px-4 sm:px-5 py-4 flex items-start gap-3 hover:bg-[var(--surface-subtle)] transition-colors"
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={task.completed}
                  aria-label={`Tandai selesai: ${task.title}`}
                  onClick={() => void updateTask(task.id, { completed: !task.completed })}
                  className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 -m-3 sm:m-0 sm:mt-0.5 inline-flex items-center justify-center shrink-0 rounded-lg"
                >
                  <span
                    className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${
                      task.completed
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                        : 'bg-[var(--surface)] border-[var(--border-strong)] hover:border-[var(--accent)]'
                    }`}
                  >
                    {task.completed && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                  </span>
                </button>

                <div className="flex-1 min-w-0">
                  <p
                    className={`text-sm font-medium ${
                      task.completed ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink)]'
                    }`}
                  >
                    {task.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)] mt-1">
                    <span>{task.category}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        task.priority === 'Tinggi'
                          ? 'text-[var(--status-danger)] font-medium'
                          : task.priority === 'Sedang'
                          ? 'text-[var(--status-warning)] font-medium'
                          : 'text-[var(--ink-muted)]'
                      }
                    >
                      Prioritas {task.priority}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>PJ: {formatPicLabel(task.pic)}</span>
                    {task.dueDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Batas Waktu {formatDateID(task.dueDate)}</span>
                      </>
                    )}
                  </div>
                  {task.notes && (
                    <p className="text-xs text-[var(--ink-muted)] mt-1">{task.notes}</p>
                  )}
                </div>

                <ActionButtons
                  itemLabel={`tugas ${task.title}`}
                  onEdit={() => openEdit(task)}
                  onDelete={() => setDeleteTarget(task)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Ubah Tugas' : 'Tambah Tugas'}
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
            <label htmlFor="tk-title" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
              Nama Tugas <span className="text-[var(--status-danger)]">*</span>
            </label>
            <input
              id="tk-title"
              type="text"
              required
              maxLength={200}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Misal: Fitting baju akad & resepsi"
              className="field-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tk-cat" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Kategori
              </label>
              <Select
                id="tk-cat"
                ariaLabel="Kategori"
                value={form.category}
                onChange={(val) => setForm((f) => ({ ...f, category: val }))}
                className="w-full"
                options={categoryChoices.map((c) => ({ value: c, label: c }))}
              />
            </div>
            <div>
              <label htmlFor="tk-prio" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Prioritas
              </label>
              <Select
                id="tk-prio"
                ariaLabel="Prioritas"
                value={form.priority}
                onChange={(val) => setForm((f) => ({ ...f, priority: val }))}
                className="w-full"
                options={PRIORITIES.map((p) => ({ value: p, label: p }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tk-due" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Batas Waktu
              </label>
              <DateInput
                id="tk-due"
                value={form.dueDate}
                onChange={(val) => setForm((f) => ({ ...f, dueDate: val }))}
              />
            </div>
            <div>
              <label htmlFor="tk-pic" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
                Penanggung Jawab
              </label>
              <Select
                id="tk-pic"
                ariaLabel="Penanggung Jawab"
                value={form.pic}
                onChange={(val) => setForm((f) => ({ ...f, pic: val }))}
                className="w-full"
                options={PICS.map((p) => ({ value: p, label: formatPicLabel(p) }))}
              />
            </div>
          </div>

          <div>
            <label htmlFor="tk-notes" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
              Catatan
            </label>
            <textarea
              id="tk-notes"
              rows={2}
              maxLength={400}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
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

      <OptionManagerModal
        open={manageCatOpen}
        onClose={() => setManageCatOpen(false)}
        title="Kelola Kategori Tugas"
        subtitle="Hapus kategori yang tidak dipakai atau tambahkan kategori tugas baru."
        inputLabel="Tambah Kategori Baru"
        inputPlaceholder="Misal: Foto Prewedding, Pengajian, Seragam"
        items={state.taskCategories.map((cat) => ({ id: cat, label: cat }))}
        emptyMessage="Belum ada kategori tugas. Tambahkan kategori baru di atas."
        onAdd={async (label) => {
          const res = await addTaskCategory(label);
          if (res.ok) {
            showToast(`Kategori "${res.added ?? ''}" ditambahkan.`);
          }
          return res;
        }}
        onDelete={async (item) => {
          await deleteTaskCategory(item.id);
          showToast(`Kategori "${item.label}" dihapus.`);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus tugas?"
        description={`Tugas "${deleteTarget?.title ?? ''}" akan dihapus dari daftar tugas.`}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteTask(deleteTarget.id);
            showToast('Tugas dihapus.');
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
