import React, { useMemo, useState } from 'react';
import { Calendar, Check, FolderPlus, Plus, Trash2 } from 'lucide-react';
import { usePlanner } from '../../context/PlannerContext';
import { PicRole, TimelineEvent, TimelinePhase } from '../../types/planner';
import {
  computeBudgetItemBalance,
  formatDateID,
  formatIDR,
  formatPicLabel,
} from '../../utils/calculations';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DateInput } from '../ui/DateInput';
import { Select } from '../ui/Select';
import { ActionButtons, EmptyState } from '../ui/SharedPrimitives';

interface EventFormState {
  title: string;
  phase: TimelinePhase;
  date: string;
  pic: PicRole;
  completed: boolean;
  notes: string;
}

const emptyEvent = (phase: TimelinePhase = 'H-6 s/d H-4 Bulan'): EventFormState => ({
  title: '',
  phase,
  date: '',
  pic: 'Bersama',
  completed: false,
  notes: '',
});

export const TimelineModule: React.FC = () => {
  const {
    state,
    addTimelinePhase,
    deleteTimelinePhase,
    addTimelineEvent,
    updateTimelineEvent,
    deleteTimelineEvent,
    showToast,
  } = usePlanner();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EventFormState>(
    emptyEvent(state.timelinePhases[0] ?? 'H-6 s/d H-4 Bulan')
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TimelineEvent | null>(null);

  const [phaseModalOpen, setPhaseModalOpen] = useState(false);
  const [newPhaseName, setNewPhaseName] = useState('');
  const [phaseError, setPhaseError] = useState<string | null>(null);
  const [deletePhaseTarget, setDeletePhaseTarget] = useState<{
    phase: string;
    eventCount: number;
  } | null>(null);

  const paymentDeadlines = useMemo(() => {
    return state.budgetItems
      .filter((item) => Boolean(item.deadline))
      .map((item) => ({
        item,
        balance: computeBudgetItemBalance(item.realisasi, item.dpLunas),
      }))
      .sort((a, b) => a.item.deadline.localeCompare(b.item.deadline));
  }, [state.budgetItems]);

  const openAdd = (phase?: TimelinePhase) => {
    const fallbackPhase = phase ?? state.timelinePhases[0] ?? '';
    if (!fallbackPhase) {
      setNewPhaseName('');
      setPhaseError(null);
      setPhaseModalOpen(true);
      showToast('Tambahkan tahap jadwal persiapan terlebih dahulu.');
      return;
    }
    setEditingId(null);
    setForm(emptyEvent(fallbackPhase));
    setFormError(null);
    setModalOpen(true);
  };

  const handleAddPhase = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await addTimelinePhase(newPhaseName);
    if (!res.ok) {
      setPhaseError(res.error ?? 'Gagal menambahkan tahap.');
      return;
    }
    setPhaseModalOpen(false);
    setNewPhaseName('');
    setPhaseError(null);
    showToast(`Tahap "${res.added ?? ''}" ditambahkan.`);
  };

  const handleConfirmDeletePhase = async () => {
    if (!deletePhaseTarget) return;
    await deleteTimelinePhase(deletePhaseTarget.phase);
    showToast(`Tahap "${deletePhaseTarget.phase}" dihapus.`);
    setDeletePhaseTarget(null);
  };

  const openEdit = (ev: TimelineEvent) => {
    setEditingId(ev.id);
    setForm({
      title: ev.title,
      phase: ev.phase,
      date: ev.date,
      pic: ev.pic,
      completed: ev.completed,
      notes: ev.notes,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError('Judul agenda wajib diisi.');
      return;
    }
    const payload = {
      ...form,
      title: form.title.trim(),
      notes: form.notes.trim(),
    };
    if (editingId) {
      await updateTimelineEvent(editingId, payload);
      showToast('Agenda diperbarui.');
    } else {
      await addTimelineEvent(payload);
      showToast('Agenda ditambahkan ke jadwal persiapan.');
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
        <p className="text-xs text-[var(--ink-muted)]">
          Tanggal acara:{' '}
          <span className="font-semibold text-[var(--ink)]">
            {formatDateID(state.profile.weddingDate, true)}
          </span>
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setNewPhaseName('');
              setPhaseError(null);
              setPhaseModalOpen(true);
            }}
            className="btn-secondary"
          >
            <FolderPlus className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            Tahap
          </button>
          <button type="button" onClick={() => openAdd()} className="btn-primary">
            <Plus className="w-4 h-4" aria-hidden="true" />
            Tambah Agenda
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-5">
          {state.timelinePhases.length === 0 ? (
            <EmptyState
              title="Belum ada tahap jadwal persiapan"
              description="Tambahkan tahap persiapan seperti H-6 Bulan, H-1 Bulan, atau Hari H untuk menyusun jadwal Anda."
              actionLabel="Tambah Tahap"
              onAction={() => {
                setNewPhaseName('');
                setPhaseError(null);
                setPhaseModalOpen(true);
              }}
            />
          ) : (
            state.timelinePhases.map((phase) => {
              const phaseEvents = state.timelineEvents
                .filter((e) => e.phase === phase)
                .sort((a, b) => (a.date || '9999-12-31').localeCompare(b.date || '9999-12-31'));

              return (
                <section
                  key={phase}
                  aria-label={`Tahap ${phase}`}
                  className="surface-card overflow-hidden"
                >
                  <div className="px-5 py-3.5 bg-[var(--surface-subtle)] border-b border-[var(--border)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[var(--ink)]">{phase}</h3>
                      <p className="text-xs text-[var(--ink-muted)]">
                        {phaseEvents.filter((e) => e.completed).length} / {phaseEvents.length} selesai
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openAdd(phase)}
                        aria-label={`Tambah agenda di tahap ${phase}`}
                        className="btn-secondary min-h-[44px] sm:min-h-[34px] px-3 py-1.5 text-xs"
                      >
                        <Plus className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                        Tambah
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeletePhaseTarget({ phase, eventCount: phaseEvents.length })
                        }
                        aria-label={`Hapus tahap ${phase}`}
                        title={`Hapus tahap ${phase}`}
                        className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--status-danger)] hover:border-[var(--status-danger-border)] hover:bg-[var(--status-danger-bg)] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                {phaseEvents.length === 0 ? (
                  <div className="px-5 py-5 text-xs text-[var(--ink-muted)]">
                    Belum ada agenda pada tahap {phase}.
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--border)]">
                    {phaseEvents.map((ev) => (
                      <li
                        key={ev.id}
                        className="px-5 py-3.5 flex items-start gap-3 hover:bg-[var(--surface-subtle)] transition-colors"
                      >
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={ev.completed}
                          aria-label={`Tandai selesai: ${ev.title}`}
                          onClick={() =>
                            void updateTimelineEvent(ev.id, { completed: !ev.completed })
                          }
                          className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 -m-3 sm:m-0 sm:mt-0.5 inline-flex items-center justify-center shrink-0 rounded-lg"
                        >
                          <span
                            className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${
                              ev.completed
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                                : 'bg-[var(--surface)] border-[var(--border-strong)] hover:border-[var(--accent)]'
                            }`}
                          >
                            {ev.completed && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                          </span>
                        </button>
                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-sm font-medium ${
                              ev.completed ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink)]'
                            }`}
                          >
                            {ev.title}
                          </p>
                          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                            {ev.date ? formatDateID(ev.date) : 'Tanggal fleksibel'} · PJ: {formatPicLabel(ev.pic)}
                          </p>
                          {ev.notes && (
                            <p className="text-xs text-[var(--ink-muted)] mt-1">{ev.notes}</p>
                          )}
                        </div>
                        <ActionButtons
                          itemLabel={`agenda ${ev.title}`}
                          onEdit={() => openEdit(ev)}
                          onDelete={() => setDeleteTarget(ev)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
                </section>
              );
            })
          )}
        </div>

        <aside className="xl:col-span-4 surface-card overflow-hidden">
          <div className="px-5 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border)]">
            <h3 className="text-sm font-semibold text-[var(--ink)]">Jadwal Pelunasan</h3>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Diambil otomatis dari jatuh tempo pada Anggaran Nikah.
            </p>
          </div>
          {paymentDeadlines.length === 0 ? (
            <div className="p-6 text-center">
              <Calendar className="w-6 h-6 text-[var(--ink-muted)] mx-auto mb-2" aria-hidden="true" />
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                Isi tanggal jatuh tempo pada rincian biaya di Anggaran Nikah agar muncul di sini.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {paymentDeadlines.map(({ item, balance }) => (
                <li key={item.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--ink)] truncate">{item.name}</p>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                      {formatDateID(item.deadline)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-xs idr-num font-semibold ${
                        balance.state === 'lunas'
                          ? 'text-[var(--status-success)]'
                          : 'text-[var(--status-warning)]'
                      }`}
                    >
                      {balance.state === 'lunas' ? 'Lunas' : formatIDR(balance.remaining)}
                    </p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {balance.state === 'lunas' ? 'Sudah lunas' : 'Sisa bayar'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Ubah Agenda' : 'Tambah Agenda'}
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
            <label htmlFor="tl-title" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
              Nama Agenda <span className="text-[var(--status-danger)]">*</span>
            </label>
            <input
              id="tl-title"
              type="text"
              required
              maxLength={200}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Misal: Pertemuan teknis dengan vendor"
              className="field-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="tl-phase"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Tahap Persiapan
              </label>
              <Select
                id="tl-phase"
                ariaLabel="Tahap Persiapan"
                value={form.phase}
                onChange={(val) => setForm((f) => ({ ...f, phase: val }))}
                className="w-full"
                options={[
                  ...state.timelinePhases.map((p) => ({ value: p, label: p })),
                  ...(form.phase && !state.timelinePhases.includes(form.phase)
                    ? [{ value: form.phase, label: form.phase }]
                    : []),
                ]}
              />
            </div>
            <div>
              <label
                htmlFor="tl-date"
                className="block text-xs font-medium text-[var(--ink)] mb-1.5"
              >
                Tanggal Target
              </label>
              <DateInput
                id="tl-date"
                value={form.date}
                onChange={(val) => setForm((f) => ({ ...f, date: val }))}
              />
            </div>
          </div>

          <div>
            <label htmlFor="tl-pic" className="block text-xs font-medium text-[var(--ink)] mb-1.5">
              Penanggung Jawab
            </label>
            <Select
              id="tl-pic"
              ariaLabel="Penanggung Jawab"
              value={form.pic}
              onChange={(val) => setForm((f) => ({ ...f, pic: val }))}
              className="w-full"
              options={[
                { value: 'Bersama', label: 'Bersama' },
                { value: 'CPW', label: 'Pihak Wanita' },
                { value: 'CPP', label: 'Pihak Pria' },
              ]}
            />
          </div>

          <div>
            <label
              htmlFor="tl-notes"
              className="block text-xs font-medium text-[var(--ink)] mb-1.5"
            >
              Catatan
            </label>
            <textarea
              id="tl-notes"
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

      <Modal
        open={phaseModalOpen}
        onClose={() => setPhaseModalOpen(false)}
        title="Tambah Tahap Jadwal"
        subtitle="Tambahkan tahapan baru untuk mengelompokkan agenda persiapan."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddPhase} className="space-y-4">
          {phaseError && (
            <p
              role="alert"
              className="text-xs text-[var(--status-danger)] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] rounded-lg px-3 py-2"
            >
              {phaseError}
            </p>
          )}
          <div>
            <label
              htmlFor="tl-new-phase"
              className="block text-xs font-medium text-[var(--ink)] mb-1.5"
            >
              Nama Tahap <span className="text-[var(--status-danger)]">*</span>
            </label>
            <input
              id="tl-new-phase"
              type="text"
              required
              maxLength={80}
              value={newPhaseName}
              onChange={(e) => {
                setNewPhaseName(e.target.value);
                if (phaseError) setPhaseError(null);
              }}
              placeholder="Misal: H-1 Tahun, Lamaran, Pasca Acara"
              className="field-input"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setPhaseModalOpen(false)}
              className="btn-secondary"
            >
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Tambah Tahap
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus agenda?"
        description={`Agenda "${deleteTarget?.title ?? ''}" akan dihapus dari jadwal persiapan.`}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteTimelineEvent(deleteTarget.id);
            showToast('Agenda dihapus.');
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deletePhaseTarget)}
        title={`Hapus tahap "${deletePhaseTarget?.phase ?? ''}"?`}
        description={
          deletePhaseTarget && deletePhaseTarget.eventCount > 0
            ? `Tahap "${deletePhaseTarget.phase}" beserta ${deletePhaseTarget.eventCount} agenda di dalamnya akan dihapus. Anda bisa menambahkan tahap baru kapan saja.`
            : `Tahap "${deletePhaseTarget?.phase ?? ''}" akan dihapus dari jadwal persiapan.`
        }
        onConfirm={() => void handleConfirmDeletePhase()}
        onCancel={() => setDeletePhaseTarget(null)}
      />
    </div>
  );
};
