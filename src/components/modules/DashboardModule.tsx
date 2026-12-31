import React, { useMemo, useState } from 'react';
import {
  Calendar,
  FileDown,
  FileSpreadsheet,
  RotateCcw,
  UserCheck,
  UserPen,
} from 'lucide-react';
import { usePlanner } from '../../context/PlannerContext';
import { useTheme } from '../../context/ThemeContext';
import { ModuleId } from '../../types/planner';
import { RestoreDefaultDialog } from '../RestoreDefaultDialog';
import {
  calculateDaysRemaining,
  computeBudgetItemBalance,
  computeBudgetSummary,
  computeGuestSummary,
  computeKuaSummary,
  computeMaharSummary,
  computeOverallProgress,
  computeSeserahanSummary,
  formatDateID,
  formatIDR,
  formatPicLabel,
} from '../../utils/calculations';
import { downloadWeddingSummaryPdf } from '../../utils/pdfGenerator';

interface DashboardModuleProps {
  onNavigate: (mod: ModuleId) => void;
  onOpenProfileModal: () => void;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  onNavigate,
  onOpenProfileModal,
}) => {
  const {
    state,
    isTemplateMode,
    hasUserData,
    enableTemplateMode,
    switchToUserProfile,
    resetPlannerData,
    showToast,
  } = usePlanner();
  const { accent } = useTheme();
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const handleDownloadPdf = () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const result = downloadWeddingSummaryPdf(state, accent);
      showToast(`Ringkasan PDF diunduh (${result.pageCount} halaman).`);
    } catch {
      showToast('Gagal membuat PDF. Silakan coba lagi.');
    } finally {
      setExportingPdf(false);
    }
  };

  const daysRemaining = useMemo(
    () => calculateDaysRemaining(state.profile.weddingDate),
    [state.profile.weddingDate]
  );

  const budgetSummary = useMemo(
    () =>
      computeBudgetSummary(
        state.profile.weddingBudget,
        state.budgetItems,
        state.budgetCategories
      ),
    [state.profile.weddingBudget, state.budgetItems, state.budgetCategories]
  );

  const seserahanSummary = useMemo(
    () =>
      computeSeserahanSummary(
        state.profile.seserahanBudget,
        state.seserahanItems,
        state.seserahanCategories
      ),
    [state.profile.seserahanBudget, state.seserahanItems, state.seserahanCategories]
  );

  const guestSummary = useMemo(() => computeGuestSummary(state.guests), [state.guests]);

  const kuaSummary = useMemo(
    () => computeKuaSummary(state.kuaRequirements, state.kuaWorkflowSteps),
    [state.kuaRequirements, state.kuaWorkflowSteps]
  );

  const maharSummary = useMemo(() => computeMaharSummary(state.maharItems), [state.maharItems]);

  const overall = useMemo(() => computeOverallProgress(state), [state]);

  const coupleHeading =
    state.profile.groomName || state.profile.brideName
      ? `${state.profile.groomName || 'Calon Pengantin Pria'} & ${
          state.profile.brideName || 'Calon Pengantin Wanita'
        }`
      : 'Rencana Pernikahan Anda';

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="surface-card p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <p className="text-xs font-medium text-[var(--accent)]">
            {isTemplateMode ? 'Contoh Data · ' : 'Tanggal Acara · '}
            {formatDateID(state.profile.weddingDate, true)}
          </p>
          <h2
            data-testid="dashboard-couple-heading"
            className="font-editorial text-3xl sm:text-4xl font-semibold text-[var(--ink)] leading-tight"
          >
            {coupleHeading}
          </h2>
          <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
            {isTemplateMode
              ? 'Sedang melihat contoh data. Catatan asli Anda tetap aman dan muncul kembali saat beralih ke Profil Kita.'
              : 'Ringkasan anggaran, seserahan, tamu, berkas KUA, vendor, mahar, tugas, dan jadwal persiapan dari catatan Anda.'}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            {isTemplateMode ? (
              <button
                type="button"
                onClick={() => void switchToUserProfile()}
                className="btn-primary"
              >
                <UserCheck className="w-4 h-4" aria-hidden="true" />
                Kembali ke Profil Kita
              </button>
            ) : (
              <>
                <button type="button" onClick={onOpenProfileModal} className="btn-primary">
                  <UserPen className="w-4 h-4" aria-hidden="true" />
                  Atur Profil &amp; Tanggal
                </button>
                <button type="button" onClick={enableTemplateMode} className="btn-secondary">
                  <FileSpreadsheet className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                  Lihat Contoh Data
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={exportingPdf}
              className="btn-secondary"
            >
              <FileDown className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              {exportingPdf ? 'Menyiapkan PDF...' : 'Unduh PDF'}
            </button>
            {(hasUserData || isTemplateMode) && (
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="btn-danger-outline"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Reset Data Awal
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 w-full lg:w-auto lg:flex lg:items-stretch lg:gap-4 shrink-0">
          <div
            data-testid="sisa-hari-card"
            className="bg-[var(--accent)] text-[var(--accent-fg)] rounded-xl px-4 sm:px-6 py-5 lg:min-w-[152px] flex flex-col justify-center text-center"
          >
            <span className="text-xs font-medium text-[var(--accent-fg-muted)]">Sisa Hari</span>
            <p
              data-testid="dashboard-countdown"
              className="text-3xl sm:text-4xl font-semibold idr-num mt-1"
            >
              {daysRemaining === null
                ? '-'
                : daysRemaining === 0
                ? 'Hari H'
                : daysRemaining > 0
                ? daysRemaining
                : `+${Math.abs(daysRemaining)}`}
            </p>
            <span className="text-xs text-[var(--accent-fg-muted)] mt-1">
              {daysRemaining === null
                ? 'Tanggal belum diisi'
                : daysRemaining > 0
                ? 'hari menuju akad'
                : daysRemaining === 0
                ? 'Hari acara'
                : 'hari setelah acara'}
            </span>
          </div>

          <div className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl px-4 sm:px-5 py-5 lg:min-w-[152px] flex flex-col justify-center">
            <span className="text-xs font-medium text-[var(--ink-muted)]">Progres Total</span>
            <p className="text-2xl sm:text-3xl font-semibold idr-num text-[var(--ink)] mt-1">
              {overall.percent}%
            </p>
            <div className="progress-track mt-2.5">
              <div className="progress-fill" style={{ width: `${overall.percent}%` }} />
            </div>
            <span className="text-xs text-[var(--ink-muted)] mt-1.5">
              {overall.completedUnits} / {overall.totalUnits} selesai
            </span>
          </div>
        </div>
      </section>

      <section
        aria-label="Ringkasan utama"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <button
          type="button"
          onClick={() => onNavigate('budget')}
          className="text-left surface-card hover:border-[var(--accent)] active:bg-[var(--surface-subtle)] p-5 transition-colors flex flex-col justify-between gap-2"
        >
          <span className="text-xs font-medium text-[var(--ink-muted)]">Total Biaya Anggaran</span>
          <p className="text-xl font-semibold idr-num text-[var(--ink)]">
            {formatIDR(budgetSummary.totalRealisasi)}
          </p>
          <p
            className={`text-xs ${
              budgetSummary.isOverBudget
                ? 'text-[var(--status-danger)] font-medium'
                : 'text-[var(--ink-muted)]'
            }`}
          >
            {budgetSummary.anggaranWedding > 0
              ? `Sisa anggaran ${formatIDR(budgetSummary.sisaAnggaran)}`
              : 'Target anggaran belum diatur'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('budget')}
          className="text-left surface-card hover:border-[var(--accent)] active:bg-[var(--surface-subtle)] p-5 transition-colors flex flex-col justify-between gap-2"
        >
          <span className="text-xs font-medium text-[var(--ink-muted)]">Sisa Pembayaran</span>
          <p className="text-xl font-semibold idr-num text-[var(--status-warning)]">
            {formatIDR(budgetSummary.totalSisaPembayaran)}
          </p>
          <p className="text-xs text-[var(--ink-muted)]">
            Sudah dibayar:{' '}
            <span className="idr-num font-medium text-[var(--status-success)]">
              {formatIDR(budgetSummary.totalDpLunas)}
            </span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('guests')}
          className="text-left surface-card hover:border-[var(--accent)] active:bg-[var(--surface-subtle)] p-5 transition-colors flex flex-col justify-between gap-2"
        >
          <span className="text-xs font-medium text-[var(--ink-muted)]">Kebutuhan Kursi</span>
          <p className="text-xl font-semibold idr-num text-[var(--ink)]">
            {guestSummary.kursiDibutuhkan} kursi
          </p>
          <p className="text-xs text-[var(--ink-muted)]">
            {guestSummary.totalTamuEntries} undangan · {guestSummary.terkirim} terkirim
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('kua')}
          className="text-left surface-card hover:border-[var(--accent)] active:bg-[var(--surface-subtle)] p-5 transition-colors flex flex-col justify-between gap-2"
        >
          <span className="text-xs font-medium text-[var(--ink-muted)]">Berkas KUA</span>
          <p className="text-xl font-semibold idr-num text-[var(--accent)]">
            {kuaSummary.overallCompletionPercent}%
          </p>
          <p className="text-xs text-[var(--ink-muted)]">
            Biaya tercatat:{' '}
            <span className="idr-num font-medium text-[var(--ink)]">
              {formatIDR(kuaSummary.combinedCost)}
            </span>
          </p>
        </button>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 surface-card overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-[var(--ink)]">Rincian Anggaran</h3>
              <p className="text-xs text-[var(--ink-muted)]">Total biaya per kategori</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budget')}
              className="text-xs link-accent shrink-0"
            >
              Kelola Anggaran
            </button>
          </div>

          <div className="divide-y divide-[var(--border)]">
            {budgetSummary.categories.length === 0 ? (
              <div className="px-5 sm:px-6 py-6 text-xs text-[var(--ink-muted)]">
                Belum ada kategori anggaran. Tambahkan kategori baru di menu Anggaran Nikah.
              </div>
            ) : (
              budgetSummary.categories.map((cat) => {
                const ratio =
                  budgetSummary.totalRealisasi > 0
                    ? Math.round((cat.totalRealisasi / budgetSummary.totalRealisasi) * 100)
                    : 0;
                return (
                  <div
                    key={cat.categoryId}
                    className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <span className="font-medium text-[var(--ink)] truncate">
                          {cat.order}. {cat.label}
                        </span>
                        <span className="idr-num text-[var(--ink)] font-medium">
                          {formatIDR(cat.totalRealisasi)}
                        </span>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${ratio}%` }} />
                      </div>
                    </div>
                    <span className="w-10 text-right idr-num text-xs text-[var(--ink-muted)] shrink-0">
                      {ratio}%
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <div className="px-5 sm:px-6 py-4 bg-[var(--surface-subtle)] border-t border-[var(--border)] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[var(--ink-muted)] block">Seserahan</span>
                <div className="flex items-baseline gap-1.5 flex-wrap mt-0.5">
                  <span className="idr-num font-semibold text-[var(--ink)]">
                    {formatIDR(seserahanSummary.totalRealisasi)}
                  </span>
                  <span className="text-[var(--ink-muted)]">
                    ({seserahanSummary.doneCount}/{seserahanSummary.totalCount} selesai)
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('seserahan')}
                className="link-accent shrink-0"
              >
                Buka
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[var(--ink-muted)] block">Mahar</span>
                <div className="flex items-baseline gap-1.5 flex-wrap mt-0.5">
                  <span className="idr-num font-semibold text-[var(--ink)]">
                    {formatIDR(maharSummary.totalRealisasi)}
                  </span>
                  <span className="text-[var(--ink-muted)]">
                    ({maharSummary.doneCount}/{maharSummary.totalCount} siap)
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('mahar')}
                className="link-accent shrink-0"
              >
                Buka
              </button>
            </div>
          </div>
        </section>

        <div className="xl:col-span-5 space-y-6">
          <section className="surface-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[var(--ink)]">Tagihan Jatuh Tempo</h3>
              <button
                type="button"
                onClick={() => onNavigate('budget')}
                className="text-xs link-accent shrink-0"
              >
                Lihat semua
              </button>
            </div>
            {overall.upcomingPaymentDeadlines.length === 0 ? (
              <div className="px-5 py-6 text-xs text-[var(--ink-muted)]">
                Belum ada tagihan dengan jatuh tempo pembayaran.
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {overall.upcomingPaymentDeadlines.map((item) => {
                  const bal = computeBudgetItemBalance(item.realisasi, item.dpLunas);
                  return (
                    <li
                      key={item.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--ink)] truncate">{item.name}</p>
                        <p className="text-[var(--ink-muted)] mt-0.5">
                          Jatuh tempo {formatDateID(item.deadline)}
                        </p>
                      </div>
                      <span className="idr-num font-semibold text-[var(--status-warning)] shrink-0">
                        {formatIDR(bal.remaining)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="surface-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[var(--ink)]">Tugas &amp; Jadwal Terdekat</h3>
              <button
                type="button"
                onClick={() => onNavigate('checklist')}
                className="text-xs link-accent shrink-0"
              >
                Daftar Tugas
              </button>
            </div>
            {overall.upcomingTasks.length === 0 && overall.upcomingEvents.length === 0 ? (
              <div className="px-5 py-6 text-xs text-[var(--ink-muted)] flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-[var(--ink-muted)] shrink-0" aria-hidden="true" />
                Tidak ada tugas belum selesai. Tambahkan di Daftar Tugas atau Jadwal Persiapan.
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {overall.upcomingTasks.map((t) => (
                  <li key={t.id} className="px-5 py-3 text-xs">
                    <p className="font-medium text-[var(--ink)]">{t.title}</p>
                    <p className="text-[var(--ink-muted)] mt-0.5">
                      {t.category} · PJ {formatPicLabel(t.pic)}
                      {t.dueDate ? ` · ${formatDateID(t.dueDate)}` : ''}
                    </p>
                  </li>
                ))}
                {overall.upcomingEvents.slice(0, 3).map((ev) => (
                  <li key={ev.id} className="px-5 py-3 text-xs">
                    <p className="font-medium text-[var(--ink)]">{ev.title}</p>
                    <p className="text-[var(--ink-muted)] mt-0.5">
                      Jadwal Persiapan · {ev.phase}
                      {ev.date ? ` · ${formatDateID(ev.date)}` : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <RestoreDefaultDialog
        open={confirmResetOpen}
        onConfirm={async () => {
          await resetPlannerData();
          setConfirmResetOpen(false);
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
};
