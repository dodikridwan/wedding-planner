import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialPlannerState, createReferenceExampleState } from '../data/templateData';
import {
  RESTORE_CONFIRMATION_PHRASE,
  WorkspaceSnapshot,
  applyStateUpdateToWorkspace,
  enterTemplateWorkspace,
  getActivePlannerState,
  hasPlannerUserData,
  isConfirmationTextMatched,
  restoreDefaultWorkspace,
  switchToUserWorkspace,
} from './workspaceMode';

test('hasPlannerUserData detects clean initial state vs populated user data', () => {
  const empty = createInitialPlannerState();
  assert.equal(hasPlannerUserData(empty), false);

  const withProfile = {
    ...empty,
    profile: { ...empty.profile, groomName: 'Rizky' },
  };
  assert.equal(hasPlannerUserData(withProfile), true);

  const withBudgetItem = {
    ...empty,
    budgetItems: [
      {
        id: 'bg-1',
        categoryId: 'tempat' as const,
        name: 'Gedung Utama',
        status: 'Belum' as const,
        budget: 25000000,
        realisasi: 0,
        dpLunas: 0,
        deadline: '',
        notes: '',
      },
    ],
  };
  assert.equal(hasPlannerUserData(withBudgetItem), true);
});

test('isConfirmationTextMatched requires exact confirmation sentence', () => {
  assert.equal(RESTORE_CONFIRMATION_PHRASE, 'Ya, hapus data saya. Dan mulai dari awal');
  assert.equal(isConfirmationTextMatched(''), false);
  assert.equal(isConfirmationTextMatched('ya, hapus data saya. dan mulai dari awal'), false);
  assert.equal(isConfirmationTextMatched('Ya, hapus data saya'), false);
  assert.equal(isConfirmationTextMatched('Ya, hapus data saya. Dan mulai dari awal'), true);
  assert.equal(isConfirmationTextMatched('  Ya, hapus data saya. Dan mulai dari awal  '), true);
});

test('switching to template preserves user data and switching back loads user data intact', () => {
  const userBase = createInitialPlannerState();
  const userWithData = {
    ...userBase,
    profile: {
      groomName: 'Rizky',
      brideName: 'Aulia',
      weddingDate: '2027-08-17',
      weddingBudget: 150000000,
      seserahanBudget: 12000000,
    },
    budgetItems: [
      {
        id: 'bg-user-1',
        categoryId: 'tempat' as const,
        name: 'Gedung Utama',
        status: 'On Progress' as const,
        budget: 25000000,
        realisasi: 25000000,
        dpLunas: 5000000,
        deadline: '2027-06-01',
        notes: 'DP sudah masuk',
      },
    ],
  };

  let ws: WorkspaceSnapshot = {
    mode: 'user',
    userState: userWithData,
    templateState: createReferenceExampleState(),
  };

  // Switch to template mode
  ws = enterTemplateWorkspace(ws);
  assert.equal(ws.mode, 'template');
  assert.equal(getActivePlannerState(ws).profile.groomName, 'ANDI');
  assert.equal(getActivePlannerState(ws).profile.brideName, 'NADIA');
  assert.equal(getActivePlannerState(ws).profile.weddingDate, '2028-12-24');

  // Mutate while in template mode: userState must stay untouched
  ws = applyStateUpdateToWorkspace(ws, (prev) => ({
    ...prev,
    profile: { ...prev.profile, groomName: 'EDITED TEMPLATE' },
  }));
  assert.equal(getActivePlannerState(ws).profile.groomName, 'EDITED TEMPLATE');
  assert.equal(ws.userState.profile.groomName, 'Rizky');
  assert.equal(ws.userState.budgetItems.length, 1);

  // Switch back to user profile: loads saved user data, not empty and not template
  ws = switchToUserWorkspace(ws);
  assert.equal(ws.mode, 'user');
  const active = getActivePlannerState(ws);
  assert.equal(active.profile.groomName, 'Rizky');
  assert.equal(active.profile.brideName, 'Aulia');
  assert.equal(active.profile.weddingDate, '2027-08-17');
  assert.equal(active.budgetItems.length, 1);
  assert.equal(active.budgetItems[0].name, 'Gedung Utama');
});

test('restoreDefaultWorkspace wipes user data and returns to clean user mode', () => {
  const restored = restoreDefaultWorkspace();
  assert.equal(restored.mode, 'user');
  assert.equal(hasPlannerUserData(restored.userState), false);
  assert.equal(getActivePlannerState(restored).profile.groomName, '');
  assert.equal(getActivePlannerState(restored).budgetItems.length, 0);
});
