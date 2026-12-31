import { ModuleId } from '../types/planner';

export const VALID_MODULE_IDS: readonly ModuleId[] = [
  'dashboard',
  'timeline',
  'checklist',
  'budget',
  'kua',
  'vendor',
  'guests',
  'seserahan',
  'mahar',
] as const;

export const DOUBLE_BACK_EXIT_WINDOW_MS = 2500;
export const EXIT_PROMPT_MESSAGE = 'Tekan tombol kembali sekali lagi untuk keluar.';

export interface NavHistoryState {
  __wpNav: 'guard' | 'page';
  module: ModuleId;
  seq: number;
}

export interface HistoryLike {
  readonly state: unknown;
  pushState(data: unknown, unused: string, url?: string | URL | null): void;
  replaceState(data: unknown, unused: string, url?: string | URL | null): void;
  back(): void;
  go(delta?: number): void;
}

export interface LocationLike {
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
}

interface OverlayEntry {
  id: number;
  onClose: () => void;
}

let nextOverlayId = 1;
const globalOverlayStack: OverlayEntry[] = [];

export function registerBackOverlay(onClose: () => void): () => void {
  const id = nextOverlayId++;
  globalOverlayStack.push({ id, onClose });
  return () => {
    const idx = globalOverlayStack.findIndex((entry) => entry.id === id);
    if (idx !== -1) {
      globalOverlayStack.splice(idx, 1);
    }
  };
}

export function hasOpenBackOverlay(): boolean {
  return globalOverlayStack.length > 0;
}

export function consumeTopBackOverlay(): boolean {
  const top = globalOverlayStack.pop();
  if (!top) return false;
  top.onClose();
  return true;
}

export function closeAllBackOverlays(): void {
  while (globalOverlayStack.length > 0) {
    const top = globalOverlayStack.pop();
    top?.onClose();
  }
}

export function isValidModuleId(value: unknown): value is ModuleId {
  return typeof value === 'string' && (VALID_MODULE_IDS as readonly string[]).includes(value);
}

export function parseModuleFromHash(hash: string): ModuleId | null {
  const normalized = hash.replace(/^#\/?/, '').trim().toLowerCase();
  if (!normalized) return null;
  return isValidModuleId(normalized) ? normalized : null;
}

export function buildModuleUrl(moduleId: ModuleId, location: Pick<LocationLike, 'pathname' | 'search'>): string {
  const base = `${location.pathname || '/'}${location.search || ''}`;
  return moduleId === 'dashboard' ? base : `${base}#${moduleId}`;
}

export function isNavHistoryState(state: unknown): state is NavHistoryState {
  if (!state || typeof state !== 'object') return false;
  const candidate = state as Record<string, unknown>;
  return (
    (candidate.__wpNav === 'guard' || candidate.__wpNav === 'page') &&
    isValidModuleId(candidate.module) &&
    typeof candidate.seq === 'number' &&
    Number.isFinite(candidate.seq)
  );
}

export interface BackNavigationControllerOptions {
  history: HistoryLike;
  location: LocationLike;
  onModuleChange: (moduleId: ModuleId) => void;
  onExitPrompt: () => void;
  onExitAllowed?: () => void;
  hasOpenOverlay?: () => boolean;
  consumeTopOverlay?: () => boolean;
  closeAllOverlays?: () => void;
  now?: () => number;
  exitWindowMs?: number;
}

export interface BackNavigationController {
  init(): ModuleId;
  navigateTo(moduleId: ModuleId): void;
  handlePopState(eventState: unknown): void;
  getCurrentModule(): ModuleId;
}

export function createBackNavigationController(
  options: BackNavigationControllerOptions
): BackNavigationController {
  const {
    history,
    location,
    onModuleChange,
    onExitPrompt,
    onExitAllowed,
    hasOpenOverlay = hasOpenBackOverlay,
    consumeTopOverlay = consumeTopBackOverlay,
    closeAllOverlays = closeAllBackOverlays,
    now = () => Date.now(),
    exitWindowMs = DOUBLE_BACK_EXIT_WINDOW_MS,
  } = options;

  let currentModule: ModuleId = 'dashboard';
  let currentSeq = 1;
  let lastExitAttemptAt: number | null = null;
  let pendingForwardRestores = 0;
  let isExiting = false;

  const resolveInitialModule = (): ModuleId => {
    const fromHash = parseModuleFromHash(location.hash);
    if (fromHash) return fromHash;
    if (isNavHistoryState(history.state)) return history.state.module;
    return 'dashboard';
  };

  const init = (): ModuleId => {
    isExiting = false;
    const initialModule = resolveInitialModule();
    const url = buildModuleUrl(initialModule, location);

    if (isNavHistoryState(history.state) && history.state.__wpNav === 'page') {
      currentModule = initialModule;
      currentSeq = Math.max(1, history.state.seq);
      if (history.state.module !== initialModule) {
        history.replaceState(
          { __wpNav: 'page', module: initialModule, seq: currentSeq } satisfies NavHistoryState,
          '',
          url
        );
      }
      return currentModule;
    }

    if (isNavHistoryState(history.state) && history.state.__wpNav === 'guard') {
      currentModule = initialModule;
      currentSeq = 1;
      history.pushState(
        { __wpNav: 'page', module: initialModule, seq: 1 } satisfies NavHistoryState,
        '',
        url
      );
      return currentModule;
    }

    currentModule = initialModule;
    currentSeq = 1;
    history.replaceState(
      { __wpNav: 'guard', module: initialModule, seq: 0 } satisfies NavHistoryState,
      '',
      url
    );
    history.pushState(
      { __wpNav: 'page', module: initialModule, seq: 1 } satisfies NavHistoryState,
      '',
      url
    );
    return currentModule;
  };

  const navigateTo = (moduleId: ModuleId): void => {
    isExiting = false;
    lastExitAttemptAt = null;
    if (moduleId === currentModule) return;

    const nextSeq = currentSeq + 1;
    currentModule = moduleId;
    currentSeq = nextSeq;
    history.pushState(
      { __wpNav: 'page', module: moduleId, seq: nextSeq } satisfies NavHistoryState,
      '',
      buildModuleUrl(moduleId, location)
    );
    onModuleChange(moduleId);
  };

  const handlePopState = (eventState: unknown): void => {
    if (isExiting) return;

    const navState = isNavHistoryState(eventState) ? eventState : null;

    // Ignore the synthetic popstate triggered by our own history.go(1) restoration.
    if (
      pendingForwardRestores > 0 &&
      navState &&
      navState.__wpNav === 'page' &&
      navState.seq === currentSeq
    ) {
      pendingForwardRestores -= 1;
      return;
    }

    const isForward = Boolean(navState && navState.__wpNav === 'page' && navState.seq > currentSeq);

    if (hasOpenOverlay()) {
      lastExitAttemptAt = null;
      if (!isForward) {
        consumeTopOverlay();
        pendingForwardRestores += 1;
        history.go(1);
        return;
      }
      closeAllOverlays();
    }

    if (navState && navState.__wpNav === 'page') {
      lastExitAttemptAt = null;
      currentModule = navState.module;
      currentSeq = navState.seq;
      onModuleChange(navState.module);
      return;
    }

    // Reached the bottom guard entry (or a non-app entry below it).
    if (currentModule !== 'dashboard') {
      lastExitAttemptAt = null;
      currentModule = 'dashboard';
      currentSeq = 1;
      history.pushState(
        { __wpNav: 'page', module: 'dashboard', seq: 1 } satisfies NavHistoryState,
        '',
        buildModuleUrl('dashboard', location)
      );
      onModuleChange('dashboard');
      return;
    }

    const timestamp = now();
    if (lastExitAttemptAt !== null && timestamp - lastExitAttemptAt <= exitWindowMs) {
      lastExitAttemptAt = null;
      isExiting = true;
      onExitAllowed?.();
      history.back();
      return;
    }

    lastExitAttemptAt = timestamp;
    pendingForwardRestores += 1;
    history.go(1);
    onExitPrompt();
  };

  return {
    init,
    navigateTo,
    handlePopState,
    getCurrentModule: () => currentModule,
  };
}
