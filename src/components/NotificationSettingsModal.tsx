import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Clock, Mail, Plus, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { TestEmailKind, usePlanner } from '../context/PlannerContext';
import { NotificationRecipient, NotificationRecipientRole } from '../types/planner';
import { MAX_NOTIFICATION_RECIPIENTS } from '../utils/access';
import { Modal } from './ui/Modal';
import { Select } from './ui/Select';
import { ConfirmDialog } from './ui/ConfirmDialog';

interface NotificationSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

const ROLE_OPTIONS: Array<{ value: NotificationRecipientRole; label: string }> = [
  { value: 'Utama', label: 'Utama' },
  { value: 'Pasangan', label: 'Pasangan' },
  { value: 'Tambahan', label: 'Tambahan' },
];

export const NotificationSettingsModal: React.FC<NotificationSettingsModalProps> = ({
  open,
  onClose,
}) => {
  const {
    state,
    isTemplateMode,
    switchToUserProfile,
    addNotificationRecipient,
    toggleNotificationRecipient,
    deleteNotificationRecipient,
    sendTestNotificationEmail,
    showToast,
  } = usePlanner();

  const recipients = useMemo(
    () => state.notificationRecipients ?? [],
    [state.notificationRecipients]
  );
  const activeCount = useMemo(() => recipients.filter((r) => r.active).length, [recipients]);

  const [emailInput, setEmailInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [roleInput, setRoleInput] = useState<NotificationRecipientRole>('Tambahan');
  const [formError, setFormError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<NotificationRecipient | null>(null);

  const [sendingKind, setSendingKind] = useState<TestEmailKind | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [testFeedback, setTestFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  useEffect(() => {
    if (!open) {
      setFormError(null);
      setTestFeedback(null);
    }
  }, [open]);

  const handleAddRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setAdding(true);
    try {
      const res = await addNotificationRecipient({
        email: emailInput,
        label: labelInput,
        role: roleInput,
      });
      if (!res.ok) {
        setFormError(res.error ?? 'Gagal menambahkan email penerima.');
        return;
      }
      setEmailInput('');
      setLabelInput('');
      setRoleInput('Tambahan');
      showToast(`Penerima ${res.added?.email ?? ''} ditambahkan.`);
    } finally {
      setAdding(false);
    }
  };

  const handleSendTest = async (kind: TestEmailKind) => {
    setTestFeedback(null);
    setSendingKind(kind);
    try {
      const res = await sendTestNotificationEmail(kind);
      if (res.retryAfterSeconds && res.retryAfterSeconds > 0) {
        setCooldownSec(res.retryAfterSeconds);
      } else if (res.ok) {
        setCooldownSec(60);
      }
      setTestFeedback({
        tone: res.ok ? 'success' : 'error',
        message: res.message,
      });
      if (res.ok) {
        showToast(
          kind === 'sample-digest'
            ? 'Contoh email harian berhasil dikirim.'
            : 'Email tes berhasil dikirim.'
        );
      }
    } finally {
      setSendingKind(null);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Pengaturan Notifikasi Email"
        subtitle="Atur penerima pengingat harian untuk tugas, jadwal persiapan, dan jatuh tempo."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-6">
          {isTemplateMode && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs text-[var(--accent-on-soft)] flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                Anda sedang melihat <strong>Contoh Data</strong>. Buka{' '}
                <strong>Profil Kita</strong> agar perubahan penerima ikut tersimpan.
              </span>
              <button
                type="button"
                onClick={() => void switchToUserProfile()}
                className="font-semibold underline underline-offset-2 whitespace-nowrap cursor-pointer"
              >
                Kembali ke Profil Kita
              </button>
            </div>
          )}

          <div className="p-4 bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
              <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              Jadwal Pengingat Otomatis
            </div>
            <ul className="text-xs text-[var(--ink-muted)] space-y-1.5 leading-relaxed">
              <li>
                Terkirim otomatis tiap hari pukul <strong className="text-[var(--ink)]">08.00 WIB</strong>.
              </li>
              <li>
                Mencakup tugas, jadwal persiapan, anggaran, dan jatuh tempo vendor yang belum selesai pada{' '}
                <strong className="text-[var(--ink)]">H-7, H-3, H-1, Hari H</strong>, serta
                ringkasan mingguan untuk jadwal yang lewat batas waktu.
              </li>
              <li>
                Semua pengingat pada hari tersebut digabung dalam{' '}
                <strong className="text-[var(--ink)]">1 email ringkasan</strong>.
              </li>
            </ul>
            <p className="text-[11px] text-[var(--ink-muted)] pt-2 border-t border-[var(--border)] flex items-start gap-1.5 leading-relaxed">
              <ShieldCheck
                className="w-3.5 h-3.5 text-[var(--status-success)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Email tambahan hanya menerima notifikasi dan tidak memiliki akses masuk ke aplikasi.
              </span>
            </p>
          </div>

          <section aria-label="Tambah penerima email" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--ink)]">Tambah Penerima Notifikasi</h3>
              <span className="text-xs idr-num text-[var(--ink-muted)]">
                {recipients.length} / {MAX_NOTIFICATION_RECIPIENTS} alamat
              </span>
            </div>

            {formError && (
              <p
                role="alert"
                className="text-xs text-[var(--status-danger)] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] rounded-lg px-3 py-2"
              >
                {formError}
              </p>
            )}

            <form onSubmit={handleAddRecipient} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5">
                  <label
                    htmlFor="notif-email"
                    className="block text-xs font-medium text-[var(--ink)] mb-1"
                  >
                    Alamat Email <span className="text-[var(--status-danger)]">*</span>
                  </label>
                  <input
                    id="notif-email"
                    type="email"
                    required
                    maxLength={160}
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="nama@gmail.com"
                    className="field-input"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label
                    htmlFor="notif-label"
                    className="block text-xs font-medium text-[var(--ink)] mb-1"
                  >
                    Nama / Keterangan
                  </label>
                  <input
                    id="notif-label"
                    type="text"
                    maxLength={80}
                    value={labelInput}
                    onChange={(e) => setLabelInput(e.target.value)}
                    placeholder="Contoh: Mempelai, Ibu, WO"
                    className="field-input"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label
                    htmlFor="notif-role"
                    className="block text-xs font-medium text-[var(--ink)] mb-1"
                  >
                    Peran
                  </label>
                  <Select
                    id="notif-role"
                    ariaLabel="Peran penerima email"
                    value={roleInput}
                    onChange={(val) => setRoleInput(val as NotificationRecipientRole)}
                    className="w-full"
                    options={ROLE_OPTIONS}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={adding || recipients.length >= MAX_NOTIFICATION_RECIPIENTS}
                  className="btn-primary"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  {adding ? 'Menyimpan...' : 'Tambah Penerima'}
                </button>
              </div>
            </form>
          </section>

          <section aria-label="Daftar penerima email" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--ink)]">Daftar Penerima Terdaftar</h3>
              <span className="text-xs text-[var(--ink-muted)]">
                <span className="idr-num font-semibold text-[var(--ink)]">{activeCount}</span> aktif
              </span>
            </div>

            {recipients.length === 0 ? (
              <div className="p-5 text-center border border-dashed border-[var(--border-strong)] rounded-xl bg-[var(--surface-subtle)]">
                <Mail className="w-5 h-5 text-[var(--ink-muted)] mx-auto mb-1.5" aria-hidden="true" />
                <p className="text-xs font-medium text-[var(--ink)]">
                  Belum ada email penerima notifikasi
                </p>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  Tambahkan email pasangan, keluarga, atau WO yang perlu menerima pengingat harian.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl overflow-hidden bg-[var(--surface)]">
                {recipients.map((recipient) => (
                  <li
                    key={recipient.id}
                    className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium text-[var(--ink)] truncate">
                          {recipient.label || recipient.email}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--ink-muted)]">
                          {recipient.role}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-muted)] truncate mt-0.5">
                        {recipient.email}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void toggleNotificationRecipient(recipient.id)}
                        aria-pressed={recipient.active}
                        aria-label={`${recipient.active ? 'Nonaktifkan' : 'Aktifkan'} notifikasi untuk ${recipient.email}`}
                        className={`min-h-[44px] sm:min-h-[34px] px-3 sm:px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${
                          recipient.active
                            ? 'bg-[var(--status-success-bg)] text-[var(--status-success)] border-[var(--status-success-border)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)] border-[var(--border)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {recipient.active ? 'Aktif' : 'Nonaktif'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(recipient)}
                        aria-label={`Hapus penerima ${recipient.email}`}
                        className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            aria-label="Uji pengiriman email"
            className="pt-4 border-t border-[var(--border)] space-y-3"
          >
            <div className="flex flex-col gap-3">
              <div>
                <h3 className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                  Uji Pengiriman Email
                </h3>
                <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">
                  Kirim tes koneksi atau contoh draft pengingat harian ke semua penerima aktif. Jeda kirim minimal 1 menit.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <button
                  type="button"
                  disabled={sendingKind !== null || cooldownSec > 0 || activeCount === 0 || isTemplateMode}
                  onClick={() => void handleSendTest('sample-digest')}
                  className="btn-primary justify-center whitespace-nowrap"
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  {sendingKind === 'sample-digest'
                    ? 'Mengirim...'
                    : cooldownSec > 0
                    ? `Tunggu ${cooldownSec} dtk`
                    : 'Kirim Contoh Harian'}
                </button>
                <button
                  type="button"
                  disabled={sendingKind !== null || cooldownSec > 0 || activeCount === 0 || isTemplateMode}
                  onClick={() => void handleSendTest('test')}
                  className="btn-secondary justify-center whitespace-nowrap"
                >
                  <Send className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                  {sendingKind === 'test'
                    ? 'Mengirim...'
                    : cooldownSec > 0
                    ? `Tunggu ${cooldownSec} dtk`
                    : 'Kirim Email Tes'}
                </button>
              </div>
            </div>

            {testFeedback && (
              <div
                role={testFeedback.tone === 'error' ? 'alert' : 'status'}
                className={`text-xs px-3.5 py-2.5 rounded-lg border leading-relaxed ${
                  testFeedback.tone === 'success'
                    ? 'bg-[var(--status-success-bg)] text-[var(--status-success)] border-[var(--status-success-border)]'
                    : 'bg-[var(--status-danger-bg)] text-[var(--status-danger)] border-[var(--status-danger-border)]'
                }`}
              >
                {testFeedback.message}
              </div>
            )}
          </section>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus penerima notifikasi?"
        description={`Alamat "${deleteTarget?.email ?? ''}" tidak akan lagi menerima email pengingat otomatis.`}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteNotificationRecipient(deleteTarget.id);
            showToast(`Penerima "${deleteTarget.email}" dihapus.`);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
};
