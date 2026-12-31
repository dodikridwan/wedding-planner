import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckSquare,
  Cloud,
  Database,
  FileCheck2,
  Gem,
  Gift,
  LayoutDashboard,
  Menu,
  Palette,
  Store,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import { PlannerProvider, usePlanner } from './context/PlannerContext';
import { ModuleId } from './types/planner';
import { calculateDaysRemaining, formatDateID } from './utils/calculations';
import { DashboardModule } from './components/modules/DashboardModule';
import { TimelineModule } from './components/modules/TimelineModule';
import { ChecklistNikahModule } from './components/modules/ChecklistNikahModule';
import { BudgetWeddingModule } from './components/modules/BudgetWeddingModule';
import { AdministrasiKuaModule } from './components/modules/AdministrasiKuaModule';
import { ListVendorModule } from './components/modules/ListVendorModule';
import { ListDaftarTamuModule } from './components/modules/ListDaftarTamuModule';
import { ListSeserahanModule } from './components/modules/ListSeserahanModule';
import { ListMaharModule } from './components/modules/ListMaharModule';
import { ProfileModal } from './components/ProfileModal';
import { DataManagementModal } from './components/DataManagementModal';
import { AppearanceModal } from './components/AppearanceModal';
import { AuthGateScreen } from './components/AuthGateScreen';
import { NotificationSettingsModal } from './components/NotificationSettingsModal';
import { ThemeSwitch } from './components/ui/ThemeSwitch';
import {
  BackNavigationController,
  createBackNavigationController,
  EXIT_PROMPT_MESSAGE,
  parseModuleFromHash,
  registerBackOverlay,
} from './utils/backNavigation';

interface NavItem {
  id: ModuleId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DRAWER_FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Ringkasan',
    subtitle: 'Progres persiapan, anggaran, tamu, dan jadwal terdekat.',
    icon: LayoutDashboard,
  },
  {
    id: 'timeline',
    label: 'Jadwal Persiapan',
    subtitle: 'Jadwal tahapan persiapan hingga hari acara dan pelunasan.',
    icon: CalendarClock,
  },
  {
    id: 'checklist',
    label: 'Daftar Tugas',
    subtitle: 'Tugas persiapan beserta prioritas dan penanggung jawab.',
    icon: CheckSquare,
  },
  {
    id: 'budget',
    label: 'Anggaran Nikah',
    subtitle: 'Rincian biaya, total biaya, uang muka, dan sisa bayar.',
    icon: Wallet,
  },
  {
    id: 'kua',
    label: 'Berkas KUA',
    subtitle: 'Syarat dokumen, perkiraan biaya, dan alur pendaftaran nikah.',
    icon: FileCheck2,
  },
  {
    id: 'vendor',
    label: 'Vendor',
    subtitle: 'Daftar penyedia layanan yang terhubung dengan rincian biaya.',
    icon: Store,
  },
  {
    id: 'guests',
    label: 'Daftar Tamu',
    subtitle: 'Tamu undangan cetak dan digital, status kirim, dan kebutuhan kursi.',
    icon: Users,
  },
  {
    id: 'seserahan',
    label: 'Seserahan',
    subtitle: 'Daftar barang seserahan per kategori dan perbandingan biaya.',
    icon: Gift,
  },
  {
    id: 'mahar',
    label: 'Mahar',
    subtitle: 'Rincian mahar, spesifikasi, perkiraan biaya, dan status kesiapan.',
    icon: Gem,
  },
];

const PlannerShell: React.FC = () => {
  const {
    state,
    isTemplateMode,
    switchToUserProfile,
    user,
    accessStatus,
    syncError,
    toastMessage,
    clearToast,
    showToast,
    signInWithGoogle,
  } = usePlanner();
  const [activeModule, setActiveModule] = useState<ModuleId>(() => {
    if (typeof window === 'undefined') return 'dashboard';
    return parseModuleFromHash(window.location.hash) ?? 'dashboard';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [appearanceModalOpen, setAppearanceModalOpen] = useState(false);
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);

  const activeRecipientCount = useMemo(
    () => (state.notificationRecipients ?? []).filter((r) => r.active).length,
    [state.notificationRecipients]
  );

  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeDrawerButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const navControllerRef = useRef<BackNavigationController | null>(null);
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const clearToastRef = useRef(clearToast);
  clearToastRef.current = clearToast;

  const activeNav = NAV_ITEMS.find((n) => n.id === activeModule) ?? NAV_ITEMS[0];
  const daysRemaining = useMemo(
    () => calculateDaysRemaining(state.profile.weddingDate),
    [state.profile.weddingDate]
  );

  useEffect(() => {
    if (accessStatus !== 'authorized' || typeof window === 'undefined') {
      navControllerRef.current = null;
      return;
    }

    const controller = createBackNavigationController({
      history: window.history,
      location: window.location,
      onModuleChange: (nextModule) => {
        setActiveModule(nextModule);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
      onExitPrompt: () => {
        showToastRef.current(EXIT_PROMPT_MESSAGE);
      },
      onExitAllowed: () => {
        clearToastRef.current();
      },
    });

    navControllerRef.current = controller;
    const initialModule = controller.init();
    setActiveModule(initialModule);

    const onPopState = (event: PopStateEvent) => {
      controller.handlePopState(event.state);
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (navControllerRef.current === controller) {
        navControllerRef.current = null;
      }
    };
  }, [accessStatus]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    return registerBackOverlay(() => setMobileMenuOpen(false));
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    const frameId = window.requestAnimationFrame(() => {
      closeDrawerButtonRef.current?.focus();
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        return;
      }
      if (e.key !== 'Tab' || !drawerRef.current) return;

      const focusables = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(DRAWER_FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null);

      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      menuButtonRef.current?.focus();
    };
  }, [mobileMenuOpen]);

  const handleSelectModule = (id: ModuleId) => {
    setMobileMenuOpen(false);
    if (navControllerRef.current) {
      navControllerRef.current.navigateTo(id);
    } else {
      setActiveModule(id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (accessStatus !== 'authorized') {
    return <AuthGateScreen />;
  }

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return (
          <DashboardModule
            onNavigate={handleSelectModule}
            onOpenProfileModal={() => setProfileModalOpen(true)}
          />
        );
      case 'timeline':
        return <TimelineModule />;
      case 'checklist':
        return <ChecklistNikahModule />;
      case 'budget':
        return <BudgetWeddingModule />;
      case 'kua':
        return <AdministrasiKuaModule />;
      case 'vendor':
        return <ListVendorModule />;
      case 'guests':
        return <ListDaftarTamuModule />;
      case 'seserahan':
        return <ListSeserahanModule />;
      case 'mahar':
        return <ListMaharModule />;
    }
  };

  const renderSidebar = (isDrawer: boolean) => (
    <div className="flex flex-col h-full bg-[var(--surface)] border-r border-[var(--border)]">
      <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleSelectModule('dashboard')}
          className="font-editorial text-2xl font-bold tracking-tight text-[var(--accent)] whitespace-nowrap text-left"
        >
          Wedding Planner
        </button>
        {isDrawer && (
          <button
            ref={closeDrawerButtonRef}
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup menu navigasi"
            className="lg:hidden min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] rounded-lg"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--surface-subtle)]">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-medium text-[var(--ink-muted)]">Sisa Hari</span>
          <span
            data-testid="sidebar-countdown"
            className="text-base font-semibold idr-num text-[var(--accent)]"
          >
            {daysRemaining === null
              ? '-'
              : daysRemaining >= 0
              ? `${daysRemaining} hari`
              : `H+${Math.abs(daysRemaining)}`}
          </span>
        </div>
        <p className="text-sm font-semibold text-[var(--ink)] mt-1.5 truncate">
          {state.profile.groomName || state.profile.brideName
            ? `${state.profile.groomName || 'Pihak Pria'} & ${state.profile.brideName || 'Pihak Wanita'}`
            : 'Nama pengantin belum diisi'}
        </p>
        <div className="flex items-center justify-between gap-2 mt-1">
          <span className="text-xs text-[var(--ink-muted)] truncate">
            {isTemplateMode ? 'Contoh Data' : formatDateID(state.profile.weddingDate)}
          </span>
          {isTemplateMode ? (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                void switchToUserProfile();
              }}
              className="text-xs link-accent whitespace-nowrap shrink-0"
            >
              Profil Kita
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setProfileModalOpen(true);
              }}
              className="text-xs link-accent whitespace-nowrap shrink-0"
            >
              Ubah
            </button>
          )}
        </div>
      </div>

      <nav aria-label="Menu utama" className="flex-1 overflow-y-auto px-3 py-3">
        <ul className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleSelectModule(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] lg:min-h-[40px] rounded-lg text-sm transition-colors text-left ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-on-soft)] font-semibold'
                      : 'text-[var(--ink)] hover:bg-[var(--surface-subtle)] font-medium'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[var(--accent-on-soft)]' : 'text-[var(--ink-muted)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="p-3.5 border-t border-[var(--border)] space-y-2 bg-[var(--surface-subtle)]">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setNotificationModalOpen(true);
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[44px] lg:min-h-[38px] text-xs font-medium text-[var(--ink)] bg-[var(--surface)] border border-[var(--border)] rounded-lg hover:bg-[var(--surface-hover)] transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <Bell className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
            Pengaturan Notifikasi
          </span>
          <span className="text-[11px] idr-num font-semibold text-[var(--ink-muted)] shrink-0">
            {activeRecipientCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setAppearanceModalOpen(true);
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[44px] lg:min-h-[38px] text-xs font-medium text-[var(--ink)] bg-[var(--surface)] border border-[var(--border)] rounded-lg hover:bg-[var(--surface-hover)] transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <Palette className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
            Tema Aksen
          </span>
          <span
            className="w-3 h-3 rounded-full border border-[var(--border-strong)] shrink-0 bg-[var(--accent)]"
            aria-hidden="true"
          />
        </button>

        {user ? (
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setDataModalOpen(true);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 min-h-[44px] lg:min-h-[38px] text-xs text-left text-[var(--ink)] bg-[var(--surface)] border border-[var(--border)] rounded-lg hover:bg-[var(--surface-hover)] transition-colors"
          >
            <Cloud className="w-3.5 h-3.5 text-[var(--status-success)] shrink-0" aria-hidden="true" />
            <span className="truncate flex-1">{user.email}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 min-h-[44px] lg:min-h-[38px] text-xs font-medium text-[var(--ink)] bg-[var(--surface)] border border-[var(--border)] rounded-lg hover:bg-[var(--surface-hover)] transition-colors whitespace-nowrap"
          >
            <Cloud className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
            Sinkron Akun Google
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setDataModalOpen(true);
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 min-h-[44px] lg:min-h-[36px] text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] rounded-lg transition-colors whitespace-nowrap"
        >
          <Database className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Cadangkan &amp; Kelola Data
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] flex overflow-x-clip">
      <aside className="hidden lg:block w-[264px] shrink-0 sticky top-0 h-screen">
        {renderSidebar(false)}
      </aside>

      <div
        aria-hidden={!mobileMenuOpen}
        onClick={() => setMobileMenuOpen(false)}
        className={`fixed inset-0 z-50 lg:hidden bg-[var(--backdrop)] transition-opacity duration-300 ease-out ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Navigasi Wedding Planner"
        aria-hidden={!mobileMenuOpen}
        inert={!mobileMenuOpen ? true : undefined}
        className={`fixed inset-y-0 left-0 z-50 lg:hidden w-[280px] max-w-[85vw] h-full shadow-xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        {renderSidebar(true)}
      </div>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 bg-[var(--canvas-translucent)] backdrop-blur-xs border-b border-[var(--border)] px-3 sm:px-8 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden min-h-[44px] min-w-[44px] px-2 sm:px-2.5 -ml-1 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] rounded-lg shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
              <span className="hidden sm:inline">Menu</span>
            </button>
            <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)] min-w-0">
              <span className="hidden sm:inline font-medium text-[var(--accent)] whitespace-nowrap">
                Wedding Planner
              </span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-[var(--ink)] truncate">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeSwitch />
            <button
              type="button"
              onClick={() => setNotificationModalOpen(true)}
              aria-label="Pengaturan Notifikasi"
              className="btn-secondary min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-0 px-2.5 sm:px-3 py-1.5 text-xs"
            >
              <Bell className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span className="hidden sm:inline">Notifikasi</span>
            </button>
            <button
              type="button"
              onClick={() => setDataModalOpen(true)}
              aria-label={user ? 'Data tersimpan' : 'Cadangkan dan kelola data'}
              className="btn-secondary min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-0 px-2.5 sm:px-3 py-1.5 text-xs"
            >
              {user ? (
                <Cloud className="w-4 h-4 sm:hidden text-[var(--status-success)]" aria-hidden="true" />
              ) : (
                <Database className="w-4 h-4 sm:hidden text-[var(--accent)]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{user ? 'Tersimpan' : 'Cadangkan'}</span>
            </button>
          </div>
        </header>

        {isTemplateMode && activeModule !== 'dashboard' && (
          <div
            role="status"
            className="mx-4 sm:mx-8 mt-4 px-4 py-2.5 text-xs bg-[var(--accent-soft)] text-[var(--accent-on-soft)] border border-[var(--accent-border)] rounded-lg flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              Sedang melihat <strong>Contoh Data</strong>. Data profil Anda tetap aman.
            </span>
            <button
              type="button"
              onClick={() => void switchToUserProfile()}
              className="font-semibold underline underline-offset-2 whitespace-nowrap"
            >
              Kembali ke Profil Kita
            </button>
          </div>
        )}

        {syncError && (
          <div
            role="alert"
            className="mx-4 sm:mx-8 mt-4 px-4 py-2.5 text-xs text-[var(--status-danger)] bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)] rounded-lg"
          >
            {syncError}
          </div>
        )}

        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          <div key={activeModule} className="tab-panel-enter">
            <div className="mb-6 sm:mb-7">
              <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[var(--ink)] leading-tight">
                {activeNav.label}
              </h1>
              <p className="text-sm text-[var(--ink-muted)] mt-1.5 max-w-2xl leading-relaxed">
                {activeNav.subtitle}
              </p>
            </div>

            {renderModule()}
          </div>
        </main>

        <footer className="w-full px-6 sm:px-10 lg:px-14 pt-2 pb-6 footer-mono text-[11px] sm:text-xs text-[var(--ink-muted)]">
          <div className="w-full border-t border-[var(--border)] pt-4 flex items-center justify-between gap-4">
            <span className="whitespace-nowrap">made with ♡</span>
            <span className="whitespace-nowrap text-right">powered by diks // rootquarterly</span>
          </div>
        </footer>
      </div>

      <ProfileModal open={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
      <DataManagementModal open={dataModalOpen} onClose={() => setDataModalOpen(false)} />
      <AppearanceModal open={appearanceModalOpen} onClose={() => setAppearanceModalOpen(false)} />
      <NotificationSettingsModal
        open={notificationModalOpen}
        onClose={() => setNotificationModalOpen(false)}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 sm:max-w-sm bg-[var(--toast-bg)] text-[var(--toast-fg)] text-xs px-4 py-3 rounded-lg shadow-lg flex items-center justify-between gap-3"
        >
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Tutup notifikasi"
            className="opacity-80 hover:opacity-100 p-1 -mr-1 rounded"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <PlannerProvider>
          <PlannerShell />
        </PlannerProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
