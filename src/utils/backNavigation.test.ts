import test from 'node:test';
import assert from 'node:assert/strict';
import { ModuleId } from '../types/planner';
import {
  buildModuleUrl,
  createBackNavigationController,
  DOUBLE_BACK_EXIT_WINDOW_MS,
  HistoryLike,
  LocationLike,
  parseModuleFromHash,
} from './backNavigation';

interface FakeHistoryEntry {
  state: unknown;
  url: string;
}

function createFakeBrowser(initialUrl = '/', initialState: unknown = null) {
  const entries: FakeHistoryEntry[] = [
    { state: null, url: 'https://previous-site.example/' },
    { state: initialState, url: initialUrl },
  ];
  let index = 1;
  let onPopState: ((state: unknown) => void) | null = null;

  const parseUrl = (rawUrl: string): LocationLike => {
    const hashIdx = rawUrl.indexOf('#');
    const withoutHash = hashIdx >= 0 ? rawUrl.slice(0, hashIdx) : rawUrl;
    const hash = hashIdx >= 0 ? rawUrl.slice(hashIdx) : '';
    const searchIdx = withoutHash.indexOf('?');
    const pathname = searchIdx >= 0 ? withoutHash.slice(0, searchIdx) : withoutHash;
    const search = searchIdx >= 0 ? withoutHash.slice(searchIdx) : '';
    return { pathname: pathname || '/', search, hash };
  };

  const location: LocationLike = {
    get pathname() {
      return parseUrl(entries[index]?.url ?? '/').pathname;
    },
    get search() {
      return parseUrl(entries[index]?.url ?? '/').search;
    },
    get hash() {
      return parseUrl(entries[index]?.url ?? '/').hash;
    },
  };

  const history: HistoryLike = {
    get state() {
      return entries[index]?.state ?? null;
    },
    pushState(data, _unused, url) {
      entries.splice(index + 1);
      entries.push({ state: data, url: String(url ?? entries[index]?.url ?? '/') });
      index = entries.length - 1;
    },
    replaceState(data, _unused, url) {
      entries[index] = { state: data, url: String(url ?? entries[index]?.url ?? '/') };
    },
    back() {
      this.go(-1);
    },
    go(delta = 0) {
      const next = index + delta;
      if (next < 0 || next >= entries.length) return;
      index = next;
      onPopState?.(entries[index].state);
    },
  };

  return {
    history,
    location,
    get index() {
      return index;
    },
    get entries() {
      return entries;
    },
    setPopStateListener(fn: (state: unknown) => void) {
      onPopState = fn;
    },
    pressBack() {
      history.back();
    },
    pressForward() {
      history.go(1);
    },
  };
}

test('parseModuleFromHash and buildModuleUrl handle valid and invalid hashes', () => {
  assert.equal(parseModuleFromHash(''), null);
  assert.equal(parseModuleFromHash('#'), null);
  assert.equal(parseModuleFromHash('#budget'), 'budget');
  assert.equal(parseModuleFromHash('#/vendor'), 'vendor');
  assert.equal(parseModuleFromHash('#unknown'), null);

  assert.equal(buildModuleUrl('dashboard', { pathname: '/', search: '' }), '/');
  assert.equal(buildModuleUrl('budget', { pathname: '/', search: '?foo=1' }), '/?foo=1#budget');
});

test('navigating between modules supports browser Back and Forward without exiting', () => {
  const browser = createFakeBrowser('/');
  const visited: ModuleId[] = [];
  let exitPrompts = 0;

  const controller = createBackNavigationController({
    history: browser.history,
    location: browser.location,
    onModuleChange: (m) => visited.push(m),
    onExitPrompt: () => {
      exitPrompts += 1;
    },
  });
  browser.setPopStateListener((state) => controller.handlePopState(state));

  assert.equal(controller.init(), 'dashboard');
  controller.navigateTo('budget');
  controller.navigateTo('vendor');

  assert.equal(browser.location.hash, '#vendor');
  assert.deepEqual(visited, ['budget', 'vendor']);

  browser.pressBack();
  assert.equal(controller.getCurrentModule(), 'budget');
  assert.equal(browser.location.hash, '#budget');

  browser.pressBack();
  assert.equal(controller.getCurrentModule(), 'dashboard');
  assert.equal(browser.location.hash, '');
  assert.equal(exitPrompts, 0);

  browser.pressForward();
  assert.equal(controller.getCurrentModule(), 'budget');
  assert.equal(browser.location.hash, '#budget');
});

test('pressing Back closes topmost open overlay (modal/drawer) before navigating', () => {
  const browser = createFakeBrowser('/');
  const visited: ModuleId[] = [];
  const overlayStack: Array<() => void> = [];
  const closed: string[] = [];

  const controller = createBackNavigationController({
    history: browser.history,
    location: browser.location,
    onModuleChange: (m) => visited.push(m),
    onExitPrompt: () => {},
    hasOpenOverlay: () => overlayStack.length > 0,
    consumeTopOverlay: () => {
      const top = overlayStack.pop();
      if (!top) return false;
      top();
      return true;
    },
    closeAllOverlays: () => {
      while (overlayStack.length > 0) overlayStack.pop()?.();
    },
  });
  browser.setPopStateListener((state) => controller.handlePopState(state));

  controller.init();
  controller.navigateTo('budget');

  // Open parent modal, then confirm dialog on top
  overlayStack.push(() => closed.push('modal-edit'));
  overlayStack.push(() => closed.push('confirm-delete'));

  // First Back closes confirm dialog, stays on budget
  browser.pressBack();
  assert.deepEqual(closed, ['confirm-delete']);
  assert.equal(controller.getCurrentModule(), 'budget');
  assert.equal(browser.location.hash, '#budget');

  // Second Back closes parent modal, still stays on budget
  browser.pressBack();
  assert.deepEqual(closed, ['confirm-delete', 'modal-edit']);
  assert.equal(controller.getCurrentModule(), 'budget');

  // Third Back navigates to dashboard
  browser.pressBack();
  assert.equal(controller.getCurrentModule(), 'dashboard');
  assert.deepEqual(visited, ['budget', 'dashboard']);
});

test('double-back on dashboard prompts once and exits only on second press within window', () => {
  const browser = createFakeBrowser('/');
  let clock = 1000;
  let exitPrompts = 0;
  let exitAllowed = 0;

  const controller = createBackNavigationController({
    history: browser.history,
    location: browser.location,
    onModuleChange: () => {},
    onExitPrompt: () => {
      exitPrompts += 1;
    },
    onExitAllowed: () => {
      exitAllowed += 1;
    },
    now: () => clock,
  });
  browser.setPopStateListener((state) => controller.handlePopState(state));

  controller.init();
  const activeIndex = browser.index;

  // First Back: stays in app and shows prompt
  browser.pressBack();
  assert.equal(exitPrompts, 1);
  assert.equal(exitAllowed, 0);
  assert.equal(browser.index, activeIndex);

  // Wait longer than window -> resets, still prompts instead of exiting
  clock += DOUBLE_BACK_EXIT_WINDOW_MS + 100;
  browser.pressBack();
  assert.equal(exitPrompts, 2);
  assert.equal(exitAllowed, 0);
  assert.equal(browser.index, activeIndex);

  // Press Back again within window -> allows exit to previous site (index 0)
  clock += 500;
  browser.pressBack();
  assert.equal(exitAllowed, 1);
  assert.equal(browser.index, 0);
});

test('direct deep-link to a sub-module returns to dashboard on Back before prompting to exit', () => {
  const browser = createFakeBrowser('/#vendor');
  const visited: ModuleId[] = [];
  let exitPrompts = 0;

  const controller = createBackNavigationController({
    history: browser.history,
    location: browser.location,
    onModuleChange: (m) => visited.push(m),
    onExitPrompt: () => {
      exitPrompts += 1;
    },
  });
  browser.setPopStateListener((state) => controller.handlePopState(state));

  assert.equal(controller.init(), 'vendor');

  // First Back from direct deep-link goes to dashboard
  browser.pressBack();
  assert.equal(controller.getCurrentModule(), 'dashboard');
  assert.equal(browser.location.hash, '');
  assert.deepEqual(visited, ['dashboard']);
  assert.equal(exitPrompts, 0);

  // Second Back on dashboard shows exit prompt
  browser.pressBack();
  assert.equal(exitPrompts, 1);
});
