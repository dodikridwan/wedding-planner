import React, { useMemo, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { usePlanner } from '../../context/PlannerContext';
import { GuestSide, KuaRequirementItem, KuaWorkflowStep } from '../../types/planner';
import { computeKuaSummary, formatGuestSideLabel, formatIDR } from '../../utils/calculations';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { CurrencyInput } from '../ui/CurrencyInput';
import { StatCard } from '../ui/SharedPrimitives';

export const AdministrasiKuaModule: React.FC = () => {
  const {
    state,
    addKuaRequirement,
    updateKuaRequirement,
    deleteKuaRequirement,
    addKuaWorkflowStep,
    deleteKuaWorkflowStep,
    toggleKuaWorkflowStep,
    showToast,
  } = usePlanner();

  const [addSide, setAddSide] = useState<GuestSide | null>(null);
  const [newLabel, setNewLabel] = useState('');
  const [newPrice, setNewPrice] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KuaRequirementItem | null>(null);

  const [addStepSide, setAddStepSide] = useState<GuestSide | null>(null);
  const [newStepTitle, setNewStepTitle] = useState('');
  const [newStepNote, setNewStepNote] = useState('');
  const [stepFormError, setStepFormError] = useState<string | null>(null);
  const [deleteStepTarget, setDeleteStepTarget] = useState<KuaWorkflowStep | null>(null);

  const summary = useMemo(
    () => computeKuaSummary(state.kuaRequirements, state.kuaWorkflowSteps),
    [state.kuaRequirements, state.kuaWorkflowSteps]
  );

  const cpwReqs = useMemo(
    () => state.kuaRequirements.filter((r) => r.side === 'CPW').sort((a, b) => a.order - b.order),
    [state.kuaRequirements]
  );
  const cppReqs = useMemo(
    () => state.kuaRequirements.filter((r) => r.side === 'CPP').sort((a, b) => a.order - b.order),
    [state.kuaRequirements]
  );

  const cpwSteps = useMemo(
    () =>
      state.kuaWorkflowSteps
        .filter((s) => s.side === 'CPW')
        .sort((a, b) => a.stepNumber - b.stepNumber),
    [state.kuaWorkflowSteps]
  );
  const cppSteps = useMemo(
    () =>
      state.kuaWorkflowSteps
        .filter((s) => s.side === 'CPP')
        .sort((a, b) => a.stepNumber - b.stepNumber),
    [state.kuaWorkflowSteps]
  );

  const openAddModal = (side: GuestSide) => {
    setAddSide(side);
    setNewLabel('');
    setNewPrice(0);
    setFormError(null);
  };

  const handleAddReq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addSide) return;
    if (!newLabel.trim()) {
      setFormError('Nama dokumen persyaratan wajib diisi.');
      return;
    }
    const sideItems = addSide === 'CPW' ? cpwReqs : cppReqs;
    const nextOrder = sideItems.reduce((m, r) => Math.max(m, r.order), 0) + 1;
    await addKuaRequirement({
      side: addSide,
      order: nextOrder,
      label: newLabel.trim(),
      price: newPrice,
      done: false,
    });
    showToast(
      `Syarat "${newLabel.trim()}" ditambahkan ke daftar ${formatGuestSideLabel(addSide)}.`
    );
    setAddSide(null);
  };

  const openAddStepModal = (side: GuestSide) => {
    setAddStepSide(side);
    setNewStepTitle('');
    setNewStepNote('');
    setStepFormError(null);
  };

  const handleAddStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addStepSide) return;
    if (!newStepTitle.trim()) {
      setStepFormError('Nama tahapan alur wajib diisi.');
      return;
    }
    await addKuaWorkflowStep({
      side: addStepSide,
      title: newStepTitle.trim(),
      note: newStepNote.trim(),
      done: false,
    });
    showToast(`Tahap baru ditambahkan ke alur ${formatGuestSideLabel(addStepSide)}.`);
    setAddStepSide(null);
  };

  const handlePriceBlur = (item: KuaRequirementItem, raw: string) => {
    const digits = raw.replace(/[^\d]/g, '');
    const parsed = digits ? Math.min(100000000000, parseInt(digits, 10)) : 0;
    if (parsed !== item.price) {
      void updateKuaRequirement(item.id, { price: parsed });
    }
  };

  const renderRequirementColumn = (
    title: string,
    side: GuestSide,
    items: KuaRequirementItem[],
    totalCost: number,
    doneCount: number
  ) => {
    const sideLabel = formatGuestSideLabel(side);
    return (
      <div className="surface-card overflow-hidden flex flex-col">
        <div className="px-5 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border)] flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--ink)]">{title}</h3>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              {doneCount} dari {items.length} berkas siap
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAddModal(side)}
            aria-label={`Tambah persyaratan ${sideLabel}`}
            className="btn-secondary min-h-[44px] sm:min-h-[34px] px-3 py-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
            Tambah
          </button>
        </div>

        <div className="divide-y divide-[var(--border)] flex-1">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="px-4 py-2.5 flex items-center gap-2.5 sm:gap-3 hover:bg-[var(--surface-subtle)] transition-colors"
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={item.done}
                aria-label={`${item.label} (${sideLabel})`}
                onClick={() => void updateKuaRequirement(item.id, { done: !item.done })}
                className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 -m-3 sm:m-0 inline-flex items-center justify-center shrink-0 rounded-lg"
              >
                <span
                  className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${
                    item.done
                      ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--surface)] border-[var(--border-strong)] hover:border-[var(--accent)]'
                  }`}
                >
                  {item.done && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                </span>
              </button>

              <span className="w-5 text-xs idr-num text-[var(--ink-muted)] shrink-0">{idx + 1}.</span>

              <span
                className={`flex-1 text-xs sm:text-sm leading-snug min-w-0 ${
                  item.done ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink)]'
                }`}
              >
                {item.label}
              </span>

              <div className="flex items-center gap-1 shrink-0">
                <div className="relative w-24 sm:w-28">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[var(--ink-muted)] pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label={`Biaya ${item.label} (${sideLabel})`}
                    defaultValue={
                      item.price > 0 ? item.price.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') : ''
                    }
                    key={`${item.id}-${item.price}`}
                    onBlur={(e) => handlePriceBlur(item, e.target.value)}
                    placeholder="0"
                    className="field-input min-h-[32px] pl-7 pr-2 py-1 text-right text-xs idr-num"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  aria-label={`Hapus ${item.label} (${sideLabel})`}
                  className="min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] rounded-md transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <div className="px-5 py-6 text-xs text-[var(--ink-muted)]">
              Belum ada persyaratan di daftar {sideLabel}. Klik Tambah untuk menambahkan dokumen.
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[var(--surface-subtle)] border-t border-[var(--border)] flex items-center justify-between text-xs font-semibold">
          <span className="text-[var(--ink)]">Total Biaya {sideLabel}</span>
          <span
            data-testid={`kua-total-${side.toLowerCase()}`}
            className="idr-num text-sm text-[var(--accent)]"
          >
            {formatIDR(totalCost)}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <section aria-label="Ringkasan berkas KUA" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Biaya Berkas Pihak Wanita"
          value={formatIDR(summary.cpwTotalCost)}
          sublabel={`${summary.cpwDoneCount} / ${summary.cpwTotalCount} berkas selesai`}
        />
        <StatCard
          label="Biaya Berkas Pihak Pria"
          value={formatIDR(summary.cppTotalCost)}
          sublabel={`${summary.cppDoneCount} / ${summary.cppTotalCount} berkas selesai`}
        />
        <StatCard
          label="Progres Berkas KUA"
          tone="accent"
          value={<span data-testid="kua-progress-percent">{summary.overallCompletionPercent}%</span>}
          sublabel={
            <>
              Total gabungan:{' '}
              <span className="idr-num text-[var(--ink)] font-medium">
                {formatIDR(summary.combinedCost)}
              </span>
            </>
          }
        />
      </section>

      <section aria-label="Daftar syarat dokumen KUA">
        <div className="mb-4">
          <h2 className="font-editorial text-2xl font-semibold text-[var(--ink)]">
            Persyaratan Dokumen Pernikahan
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Centang dokumen yang sudah siap dan catat perkiraan biaya pengurusannya.
          </p>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {renderRequirementColumn(
            'Syarat Pihak Wanita',
            'CPW',
            cpwReqs,
            summary.cpwTotalCost,
            summary.cpwDoneCount
          )}
          {renderRequirementColumn(
            'Syarat Pihak Pria',
            'CPP',
            cppReqs,
            summary.cppTotalCost,
            summary.cppDoneCount
          )}
        </div>
      </section>

      <section aria-label="Alur pendaftaran nikah" className="space-y-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[var(--ink)]">
            Alur Pendaftaran Pernikahan
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Tandai setiap tahapan pengurusan surat dari RT/RW hingga bimbingan perkawinan.
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {[
            { title: 'Alur Pihak Wanita', side: 'CPW' as GuestSide, steps: cpwSteps },
            { title: 'Alur Pihak Pria', side: 'CPP' as GuestSide, steps: cppSteps },
          ].map((group) => {
            const groupSideLabel = formatGuestSideLabel(group.side);
            return (
              <div key={group.title} className="surface-card overflow-hidden">
                <div className="px-5 py-3.5 bg-[var(--surface-subtle)] border-b border-[var(--border)] flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[var(--ink)]">{group.title}</h3>
                  <button
                    type="button"
                    onClick={() => openAddStepModal(group.side)}
                    aria-label={`Tambah tahap alur ${groupSideLabel}`}
                    className="btn-secondary min-h-[44px] sm:min-h-[34px] px-3 py-1.5 text-xs shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                    Tambah
                  </button>
                </div>
                {group.steps.length === 0 ? (
                  <div className="px-5 py-6 text-xs text-[var(--ink-muted)]">
                    Belum ada tahap alur untuk {groupSideLabel}. Klik Tambah untuk membuat tahap baru.
                  </div>
                ) : (
                  <ol className="divide-y divide-[var(--border)]">
                    {group.steps.map((step) => (
                      <li
                        key={step.id}
                        className="p-4 flex items-start gap-3 hover:bg-[var(--surface-subtle)] transition-colors"
                      >
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={step.done}
                          aria-label={`Tahap ${step.stepNumber} ${formatGuestSideLabel(step.side)}: ${step.title}`}
                          onClick={() => void toggleKuaWorkflowStep(step.id)}
                          className={`mt-0.5 w-6 h-6 rounded-full border flex items-center justify-center text-xs font-mono font-semibold shrink-0 transition-colors ${
                            step.done
                              ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                              : 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--accent)] hover:border-[var(--accent)]'
                          }`}
                        >
                          {step.done ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : step.stepNumber}
                        </button>
                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-sm font-medium leading-snug ${
                              step.done ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink)]'
                            }`}
                          >
                            {step.title}
                          </p>
                          {step.note && (
                            <p className="text-xs text-[var(--ink-muted)] mt-1">{step.note}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteStepTarget(step)}
                          aria-label={`Hapus tahap ${step.stepNumber} ${formatGuestSideLabel(step.side)}`}
                          className="min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] rounded-md transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <Modal
        open={Boolean(addSide)}
        onClose={() => setAddSide(null)}
        title={addSide ? `Tambah Persyaratan ${formatGuestSideLabel(addSide)}` : 'Tambah Persyaratan'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddReq} className="space-y-4">
          {formError && (
            <p
              role="alert"
              className="text-xs text-[var(--status-danger)] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] rounded-lg px-3 py-2"
            >
              {formError}
            </p>
          )}
          <div>
            <label
              htmlFor="kua-label"
              className="block text-xs font-medium text-[var(--ink)] mb-1.5"
            >
              Nama Dokumen <span className="text-[var(--status-danger)]">*</span>
            </label>
            <input
              id="kua-label"
              type="text"
              required
              maxLength={200}
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Misal: Surat rekomendasi numpang nikah"
              className="field-input"
            />
          </div>
          <CurrencyInput
            id="kua-price"
            label="Perkiraan Biaya (Opsional)"
            value={newPrice}
            onChange={setNewPrice}
          />
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setAddSide(null)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Tambah
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(addStepSide)}
        onClose={() => setAddStepSide(null)}
        title={
          addStepSide
            ? `Tambah Tahap Alur ${formatGuestSideLabel(addStepSide)}`
            : 'Tambah Tahap Alur'
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddStep} className="space-y-4">
          {stepFormError && (
            <p
              role="alert"
              className="text-xs text-[var(--status-danger)] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] rounded-lg px-3 py-2"
            >
              {stepFormError}
            </p>
          )}
          <div>
            <label
              htmlFor="kua-step-title"
              className="block text-xs font-medium text-[var(--ink)] mb-1.5"
            >
              Nama Tahapan <span className="text-[var(--status-danger)]">*</span>
            </label>
            <input
              id="kua-step-title"
              type="text"
              required
              maxLength={240}
              value={newStepTitle}
              onChange={(e) => setNewStepTitle(e.target.value)}
              placeholder="Misal: Mengurus surat rekomendasi numpang nikah"
              className="field-input"
            />
          </div>
          <div>
            <label
              htmlFor="kua-step-note"
              className="block text-xs font-medium text-[var(--ink)] mb-1.5"
            >
              Catatan (Opsional)
            </label>
            <input
              id="kua-step-note"
              type="text"
              maxLength={300}
              value={newStepNote}
              onChange={(e) => setNewStepNote(e.target.value)}
              placeholder="Dokumen atau lokasi pengurusan"
              className="field-input"
            />
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setAddStepSide(null)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Tambah
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus persyaratan?"
        description={`"${deleteTarget?.label ?? ''}" akan dihapus dari daftar berkas KUA.`}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteKuaRequirement(deleteTarget.id);
            showToast('Persyaratan dihapus.');
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteStepTarget)}
        title="Hapus tahap alur?"
        description={`"${deleteStepTarget?.title ?? ''}" akan dihapus dari alur pendaftaran ${
          deleteStepTarget ? formatGuestSideLabel(deleteStepTarget.side) : ''
        }.`}
        onConfirm={async () => {
          if (deleteStepTarget) {
            await deleteKuaWorkflowStep(deleteStepTarget.id);
            showToast('Tahap alur dihapus.');
            setDeleteStepTarget(null);
          }
        }}
        onCancel={() => setDeleteStepTarget(null)}
      />
    </div>
  );
};
