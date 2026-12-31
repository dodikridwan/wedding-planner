import React, { useState } from 'react';
import { Lock, LogIn, LogOut, ShieldAlert } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';

export const AuthGateScreen: React.FC = () => {
  const { accessStatus, user, syncError, signInWithGoogle, signOutUser } = usePlanner();
  const [busy, setBusy] = useState(false);

  const handleSignIn = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOutUser();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="auth-gate-screen"
      className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] flex flex-col items-center justify-center px-4 py-10"
    >
      <div className="w-full max-w-md surface-card p-6 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-on-soft)] border border-[var(--accent-border)] mx-auto">
            {accessStatus === 'unauthorized' ? (
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Lock className="w-5 h-5" aria-hidden="true" />
            )}
          </div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-[var(--accent)]">
            Wedding Planner
          </h1>
        </div>

        {accessStatus === 'loading' ? (
          <div className="py-6 text-center space-y-3" role="status" aria-live="polite">
            <div
              className="w-6 h-6 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin mx-auto"
              aria-hidden="true"
            />
            <p className="text-sm text-[var(--ink-muted)]">Memeriksa akun Google...</p>
          </div>
        ) : accessStatus === 'unauthorized' ? (
          <div className="space-y-5" data-testid="auth-access-denied">
            <div className="space-y-2 text-center">
              <h2 className="font-editorial text-2xl font-semibold text-[var(--ink)]">
                Akses Ditolak
              </h2>
              <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
                Catatan pernikahan ini bersifat pribadi dan hanya bisa dibuka oleh dua akun Google
                yang terdaftar.
              </p>
            </div>

            {user?.email && (
              <div className="px-3.5 py-2.5 rounded-lg bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] text-xs text-[var(--status-danger)] text-center break-all">
                Akun saat ini: <strong>{user.email}</strong>
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSignOut()}
              className="btn-secondary w-full justify-center"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              {busy ? 'Mengeluarkan akun...' : 'Keluar & Ganti Akun'}
            </button>
          </div>
        ) : (
          <div className="space-y-5" data-testid="auth-login-prompt">
            <p className="text-sm text-[var(--ink-muted)] leading-relaxed text-center">
              Masuk dengan akun Google terdaftar untuk membuka dan menyinkronkan catatan persiapan
              nikah.
            </p>

            {syncError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-lg bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] text-xs text-[var(--status-danger)] leading-relaxed"
              >
                {syncError}
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSignIn()}
              className="btn-primary w-full justify-center min-h-[44px]"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              {busy ? 'Menghubungkan...' : 'Masuk dengan Google'}
            </button>

            <p className="text-[11px] text-[var(--ink-muted)] text-center leading-relaxed pt-2 border-t border-[var(--border)]">
              Hanya dua akun Google terverifikasi yang dapat mengakses data ini.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
