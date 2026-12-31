import {
  BudgetCategoryMeta,
  BudgetItem,
  KuaWorkflowStep,
  SeserahanCategoryMeta,
  SeserahanItem,
  TimelineEvent,
  VendorItem,
} from '../types/planner';

/**
 * Generates a Firestore-safe slug ID matching ^[a-zA-Z0-9_\-]+$ (max 60 chars)
 * and ensures uniqueness against existing IDs.
 */
export function createUniqueCategoryId(label: string, existingIds: string[]): string {
  const baseSlug = label
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const normalized = baseSlug || 'kategori';
  const existingSet = new Set(existingIds.map((id) => id.toLowerCase()));
  if (!existingSet.has(normalized)) {
    return normalized;
  }

  let suffix = 2;
  while (existingSet.has(`${normalized}-${suffix}`)) {
    suffix += 1;
  }
  return `${normalized}-${suffix}`.slice(0, 60);
}

export function normalizeOptionLabel(raw: string, maxLen = 60): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

export function addBudgetCategoryMeta(
  categories: BudgetCategoryMeta[],
  rawLabel: string
): { categories: BudgetCategoryMeta[]; added: BudgetCategoryMeta | null; error?: string } {
  const label = normalizeOptionLabel(rawLabel, 60);
  if (!label) {
    return { categories, added: null, error: 'Nama kategori wajib diisi.' };
  }
  const duplicate = categories.some((c) => c.label.toLowerCase() === label.toLowerCase());
  if (duplicate) {
    return { categories, added: null, error: `Kategori "${label}" sudah ada.` };
  }
  const id = createUniqueCategoryId(
    label,
    categories.map((c) => c.id)
  );
  const added: BudgetCategoryMeta = {
    id,
    order: categories.length + 1,
    label,
    defaultSubItems: [],
  };
  return {
    categories: [...categories, added],
    added,
  };
}

export function removeBudgetCategoryAndItems(
  categories: BudgetCategoryMeta[],
  budgetItems: BudgetItem[],
  vendors: VendorItem[],
  categoryId: string
): {
  categories: BudgetCategoryMeta[];
  budgetItems: BudgetItem[];
  vendors: VendorItem[];
  removedItemIds: string[];
} {
  const nextCategories = categories
    .filter((c) => c.id !== categoryId)
    .map((c, idx) => ({ ...c, order: idx + 1 }));
  const removedItemIds = budgetItems
    .filter((i) => i.categoryId === categoryId)
    .map((i) => i.id);
  const nextBudgetItems = budgetItems.filter((i) => i.categoryId !== categoryId);
  return {
    categories: nextCategories,
    budgetItems: nextBudgetItems,
    vendors,
    removedItemIds,
  };
}

export function addSeserahanCategoryMeta(
  categories: SeserahanCategoryMeta[],
  rawLabel: string
): { categories: SeserahanCategoryMeta[]; added: SeserahanCategoryMeta | null; error?: string } {
  const label = normalizeOptionLabel(rawLabel, 60);
  if (!label) {
    return { categories, added: null, error: 'Nama kategori seserahan wajib diisi.' };
  }
  const duplicate = categories.some((c) => c.label.toLowerCase() === label.toLowerCase());
  if (duplicate) {
    return { categories, added: null, error: `Kategori "${label}" sudah ada.` };
  }
  const id = createUniqueCategoryId(
    label,
    categories.map((c) => c.id)
  );
  const added: SeserahanCategoryMeta = {
    id,
    order: categories.length + 1,
    label,
  };
  return {
    categories: [...categories, added],
    added,
  };
}

export function removeSeserahanCategoryAndItems(
  categories: SeserahanCategoryMeta[],
  seserahanItems: SeserahanItem[],
  categoryId: string
): {
  categories: SeserahanCategoryMeta[];
  seserahanItems: SeserahanItem[];
  removedItemIds: string[];
} {
  const nextCategories = categories
    .filter((c) => c.id !== categoryId)
    .map((c, idx) => ({ ...c, order: idx + 1 }));
  const removedItemIds = seserahanItems
    .filter((i) => i.categoryId === categoryId)
    .map((i) => i.id);
  const nextItems = seserahanItems.filter((i) => i.categoryId !== categoryId);
  return {
    categories: nextCategories,
    seserahanItems: nextItems,
    removedItemIds,
  };
}

export function addStringOption(
  options: string[],
  rawLabel: string,
  maxLen = 60,
  emptyError = 'Nama pilihan wajib diisi.'
): { options: string[]; added: string | null; error?: string } {
  const label = normalizeOptionLabel(rawLabel, maxLen);
  if (!label) {
    return { options, added: null, error: emptyError };
  }
  const duplicate = options.some((o) => o.toLowerCase() === label.toLowerCase());
  if (duplicate) {
    return { options, added: null, error: `"${label}" sudah ada di daftar.` };
  }
  return {
    options: [...options, label],
    added: label,
  };
}

export function removeTimelinePhaseAndEvents(
  phases: string[],
  events: TimelineEvent[],
  phase: string
): {
  phases: string[];
  events: TimelineEvent[];
  removedEventIds: string[];
} {
  const nextPhases = phases.filter((p) => p !== phase);
  const removedEventIds = events.filter((e) => e.phase === phase).map((e) => e.id);
  const nextEvents = events.filter((e) => e.phase !== phase);
  return {
    phases: nextPhases,
    events: nextEvents,
    removedEventIds,
  };
}

export function removeStringOption(options: string[], target: string): string[] {
  return options.filter((o) => o !== target);
}

export function renumberKuaWorkflowSteps(steps: KuaWorkflowStep[]): KuaWorkflowStep[] {
  const cpw = steps
    .filter((s) => s.side === 'CPW')
    .sort((a, b) => a.stepNumber - b.stepNumber)
    .map((s, idx) => ({ ...s, stepNumber: idx + 1 }));
  const cpp = steps
    .filter((s) => s.side === 'CPP')
    .sort((a, b) => a.stepNumber - b.stepNumber)
    .map((s, idx) => ({ ...s, stepNumber: idx + 1 }));
  return [...cpw, ...cpp];
}
