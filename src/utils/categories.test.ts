import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addBudgetCategoryMeta,
  addSeserahanCategoryMeta,
  addStringOption,
  createUniqueCategoryId,
  removeBudgetCategoryAndItems,
  removeSeserahanCategoryAndItems,
  removeStringOption,
  removeTimelinePhaseAndEvents,
  renumberKuaWorkflowSteps,
} from './categories';
import {
  BUDGET_CATEGORIES,
  SESERAHAN_CATEGORIES,
  TIMELINE_PHASES,
  createDefaultKuaWorkflowSteps,
  createReferenceExampleState,
} from '../data/templateData';

test('createUniqueCategoryId generates safe Firestore slug and resolves collisions', () => {
  assert.equal(createUniqueCategoryId('Sepatu & Tas', []), 'sepatu-tas');
  assert.equal(createUniqueCategoryId('Pengisi Acara', ['pengisi-acara']), 'pengisi-acara-2');
  assert.equal(
    createUniqueCategoryId('Pengisi Acara', ['pengisi-acara', 'pengisi-acara-2']),
    'pengisi-acara-3'
  );
  assert.match(createUniqueCategoryId('!!!', []), /^[a-zA-Z0-9_\-]+$/);
});

test('addBudgetCategoryMeta adds a custom category and blocks duplicates case-insensitively', () => {
  const res = addBudgetCategoryMeta(BUDGET_CATEGORIES, 'Transportasi Tamu');
  assert.equal(res.error, undefined);
  assert.equal(res.added?.id, 'transportasi-tamu');
  assert.equal(res.added?.order, BUDGET_CATEGORIES.length + 1);
  assert.equal(res.categories.length, BUDGET_CATEGORIES.length + 1);

  const dup = addBudgetCategoryMeta(res.categories, 'pengisi acara');
  assert.equal(dup.added, null);
  assert.ok(dup.error);
});

test('removeBudgetCategoryAndItems deletes Pengisi Acara, renumbers remaining, and removes linked items', () => {
  const example = createReferenceExampleState();
  const res = removeBudgetCategoryAndItems(
    BUDGET_CATEGORIES,
    example.budgetItems,
    example.vendors,
    'pengisi-acara'
  );

  assert.equal(res.categories.some((c) => c.id === 'pengisi-acara'), false);
  assert.equal(res.categories.length, BUDGET_CATEGORIES.length - 1);
  assert.deepEqual(
    res.categories.map((c) => c.order),
    [1, 2, 3, 4, 5, 6, 7]
  );
  assert.ok(res.removedItemIds.includes('bg-10'));
  assert.equal(res.budgetItems.some((i) => i.categoryId === 'pengisi-acara'), false);
});

test('add and remove Seserahan categories cleanly remove Skincare & Bodycare and add custom sub-menu', () => {
  const example = createReferenceExampleState();
  const afterNoSkincare = removeSeserahanCategoryAndItems(
    SESERAHAN_CATEGORIES,
    example.seserahanItems,
    'skincare'
  );
  const afterNoBodycare = removeSeserahanCategoryAndItems(
    afterNoSkincare.categories,
    afterNoSkincare.seserahanItems,
    'bodycare'
  );

  assert.equal(afterNoBodycare.categories.some((c) => c.id === 'skincare'), false);
  assert.equal(afterNoBodycare.categories.some((c) => c.id === 'bodycare'), false);
  assert.deepEqual(
    afterNoBodycare.categories.map((c) => c.order),
    [1, 2, 3]
  );
  assert.equal(
    afterNoBodycare.seserahanItems.some((i) => i.categoryId === 'skincare' || i.categoryId === 'bodycare'),
    false
  );

  const withCustom = addSeserahanCategoryMeta(afterNoBodycare.categories, 'Sepatu & Tas');
  assert.equal(withCustom.added?.id, 'sepatu-tas');
  assert.equal(withCustom.added?.order, 4);
  assert.equal(withCustom.categories.length, 4);
});

test('timeline phases, task categories, and guest relations can be added and removed', () => {
  const example = createReferenceExampleState();
  const addedPhase = addStringOption(TIMELINE_PHASES, 'H-1 Tahun', 80);
  assert.equal(addedPhase.added, 'H-1 Tahun');
  assert.equal(addedPhase.options.length, TIMELINE_PHASES.length + 1);

  const removedPhase = removeTimelinePhaseAndEvents(
    addedPhase.options,
    example.timelineEvents,
    'H-1 Bulan'
  );
  assert.equal(removedPhase.phases.includes('H-1 Bulan'), false);
  assert.ok(removedPhase.removedEventIds.includes('tl-3'));
  assert.equal(removedPhase.events.some((e) => e.phase === 'H-1 Bulan'), false);

  const trimmed = removeStringOption(['Keluarga', 'Tetangga', 'Dll'], 'Tetangga');
  assert.deepEqual(trimmed, ['Keluarga', 'Dll']);
});

test('renumberKuaWorkflowSteps keeps CPW and CPP steps sequentially numbered after deletion', () => {
  const defaults = createDefaultKuaWorkflowSteps();
  const withoutStep2 = defaults.filter((s) => s.id !== 'kua-step-cpw-2');
  const renumbered = renumberKuaWorkflowSteps(withoutStep2);
  const cpwNums = renumbered.filter((s) => s.side === 'CPW').map((s) => s.stepNumber);
  const cppNums = renumbered.filter((s) => s.side === 'CPP').map((s) => s.stepNumber);
  assert.deepEqual(cpwNums, [1, 2, 3, 4]);
  assert.deepEqual(cppNums, [1, 2, 3, 4, 5]);
});
