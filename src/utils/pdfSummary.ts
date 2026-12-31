import { PlannerState } from '../types/planner';
import {
  calculateDaysRemaining,
  computeBudgetItemBalance,
  computeBudgetSummary,
  computeGuestSummary,
  computeKuaSummary,
  computeMaharSummary,
  computeOverallProgress,
  computeSeserahanSummary,
  computeVendorSummary,
  formatDateID,
  formatGuestSideLabel,
  formatIDR,
  formatPicLabel,
} from './calculations';
import { ACCENT_PALETTES, AccentId, DEFAULT_APPEARANCE } from './theme';

export const EMPTY_PDF_VALUE = 'Belum diisi';

export type RgbTuple = [number, number, number];
export type CategoryCompletionState = 'Selesai' | 'Belum' | 'Kosong';

export interface PdfAccentTheme {
  id: AccentId;
  label: string;
  primaryHex: string;
  primary: RgbTuple;
  soft: RgbTuple;
  softTint: RgbTuple;
  onSoft: RgbTuple;
}

export interface PdfHeaderSummary {
  coupleName: string;
  weddingDateLabel: string;
  daysRemainingNumber: string;
  daysRemainingCaption: string;
  daysRemainingLabel: string;
  overallPercent: number;
  completedUnits: number;
  totalUnits: number;
  exportedAtLabel: string;
  filename: string;
}

export interface PdfPrepItemRow {
  title: string;
  meta: string;
  dateLabel: string;
  statusLabel: string;
  isOverdue: boolean;
}

export interface PdfPrepDoneRow {
  title: string;
  meta: string;
}

export interface PdfPrepModuleSummary {
  doneCount: number;
  pendingCount: number;
  totalCount: number;
  percent: number;
  pendingRows: PdfPrepItemRow[];
  pendingOverflowCount: number;
  completedRows: PdfPrepDoneRow[];
  completedTitles: string[];
  completedOverflowCount: number;
}

export interface PdfKuaHighlightItem {
  tag: string;
  label: string;
}

export interface PdfKuaSummary {
  overallPercent: number;
  doneCount: number;
  pendingCount: number;
  totalCount: number;
  cpwDone: number;
  cpwTotal: number;
  cppDone: number;
  cppTotal: number;
  workflowDone: number;
  workflowTotal: number;
  combinedCostLabel: string;
  pendingItems: PdfKuaHighlightItem[];
  pendingHighlights: string[];
  pendingOverflowCount: number;
  completedItems: PdfKuaHighlightItem[];
  completedHighlights: string[];
  completedOverflowCount: number;
}

export interface PdfBudgetCategoryRow {
  order: number;
  label: string;
  doneCount: number;
  totalCount: number;
  statusLabel: CategoryCompletionState;
  perkiraanLabel: string;
  realisasiLabel: string;
  dibayarLabel: string;
  sisaLabel: string;
  sharePercent: number;
}

export interface PdfUpcomingPaymentRow {
  name: string;
  categoryLabel: string;
  deadlineLabel: string;
  remainingLabel: string;
  statusLabel: string;
  isOverdue: boolean;
}

export interface PdfFinanceSummary {
  hasTarget: boolean;
  targetLabel: string;
  perkiraanLabel: string;
  realisasiLabel: string;
  sudahDibayarLabel: string;
  sisaPembayaranLabel: string;
  sisaAnggaranLabel: string;
  isOverBudget: boolean;
  budgetUsagePercent: number;
  paidPercent: number;
  doneItemsCount: number;
  totalItemsCount: number;
  categoriesDoneCount: number;
  categoriesPendingCount: number;
  categoriesEmptyCount: number;
  categoryRows: PdfBudgetCategoryRow[];
  upcomingPayments: PdfUpcomingPaymentRow[];
  upcomingPaymentsOverflowCount: number;
}

export interface PdfGuestSummary {
  hasGuests: boolean;
  totalInvitations: number;
  sentCount: number;
  unsentCount: number;
  seatsNeeded: number;
  sentPercent: number;
  printedCount: number;
  digitalCount: number;
  cpwSeats: number;
  cppSeats: number;
}

export interface PdfSeserahanCategoryRow {
  order: number;
  label: string;
  doneCount: number;
  totalCount: number;
  statusLabel: CategoryCompletionState;
  realisasiLabel: string;
}

export interface PdfOthersSummary {
  vendor: {
    hasData: boolean;
    totalCount: number;
    dealCount: number;
    pendingCount: number;
    cancelledCount: number;
    percent: number;
    totalAgreedLabel: string;
    totalDepositLabel: string;
    totalRemainingLabel: string;
  };
  seserahan: {
    hasData: boolean;
    targetLabel: string;
    realisasiLabel: string;
    doneCount: number;
    pendingCount: number;
    totalCount: number;
    percent: number;
    categoriesDoneCount: number;
    categoriesPendingCount: number;
    categoryRows: PdfSeserahanCategoryRow[];
  };
  mahar: {
    hasData: boolean;
    anggaranLabel: string;
    realisasiLabel: string;
    doneCount: number;
    pendingCount: number;
    totalCount: number;
    percent: number;
  };
}

export interface WeddingPdfReportData {
  theme: PdfAccentTheme;
  header: PdfHeaderSummary;
  preparation: {
    checklist: PdfPrepModuleSummary;
    timeline: PdfPrepModuleSummary;
    kua: PdfKuaSummary;
  };
  finance: PdfFinanceSummary;
  guests: PdfGuestSummary;
  others: PdfOthersSummary;
}

const MONTHS_ID_FULL = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function hexToRgb(hex: string): RgbTuple {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return [123, 42, 62];
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return [123, 42, 62];
  return [r, g, b];
}

export function mixRgbWithWhite(rgb: RgbTuple, weight: number): RgbTuple {
  const safe = Math.max(0, Math.min(1, weight));
  return [
    Math.round(255 - (255 - rgb[0]) * safe),
    Math.round(255 - (255 - rgb[1]) * safe),
    Math.round(255 - (255 - rgb[2]) * safe),
  ];
}

/**
 * Resolves the active accent palette strictly for a light-paper PDF surface,
 * regardless of whether the web app is currently in dark mode.
 */
export function getPdfAccentTheme(accent: AccentId): PdfAccentTheme {
  const palette =
    ACCENT_PALETTES.find((item) => item.id === accent) ??
    ACCENT_PALETTES.find((item) => item.id === DEFAULT_APPEARANCE.accent) ??
    ACCENT_PALETTES[0];
  const primary = hexToRgb(palette.primary);
  const soft = hexToRgb(palette.soft);
  const onSoft = hexToRgb(palette.onSoft);
  return {
    id: palette.id,
    label: palette.label,
    primaryHex: palette.primary,
    primary,
    soft,
    softTint: mixRgbWithWhite(primary, 0.075),
    onSoft,
  };
}

/**
 * Generates export filename: Ringkasan-Pernikahan-[ExportTANGGAL-JAM].pdf
 * Example: Ringkasan-Pernikahan-20261227-0938.pdf
 */
export function buildPdfFilename(exportedAt: Date = new Date()): string {
  const year = exportedAt.getFullYear();
  const month = pad2(exportedAt.getMonth() + 1);
  const day = pad2(exportedAt.getDate());
  const hours = pad2(exportedAt.getHours());
  const minutes = pad2(exportedAt.getMinutes());
  return `Ringkasan-Pernikahan-${year}${month}${day}-${hours}${minutes}.pdf`;
}

export function formatExportTimestampID(exportedAt: Date = new Date()): string {
  const day = exportedAt.getDate();
  const monthName = MONTHS_ID_FULL[exportedAt.getMonth()] ?? '';
  const year = exportedAt.getFullYear();
  const hours = pad2(exportedAt.getHours());
  const minutes = pad2(exportedAt.getMinutes());
  return `${day} ${monthName} ${year}, ${hours}.${minutes}`;
}

export function sanitizePdfText(value: string): string {
  return value
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF\n]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateText(text: string, maxChars: number): string {
  const clean = sanitizePdfText(text);
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars - 3);
  const lastSpace = sliced.lastIndexOf(' ');
  const safeSlice = lastSpace > maxChars * 0.55 ? sliced.slice(0, lastSpace) : sliced;
  return `${safeSlice.trimEnd()}...`;
}

export function isIsoDateValid(isoDate: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(isoDate.trim());
}

export function getReferenceIsoDate(referenceDate: Date = new Date()): string {
  return `${referenceDate.getFullYear()}-${pad2(referenceDate.getMonth() + 1)}-${pad2(
    referenceDate.getDate()
  )}`;
}

export function isIsoDateOverdue(isoDate: string, referenceDate: Date = new Date()): boolean {
  const clean = isoDate.trim();
  if (!isIsoDateValid(clean)) return false;
  return clean < getReferenceIsoDate(referenceDate);
}

/**
 * Sorts items so dated entries come first in ascending order (overdue first, then nearest upcoming),
 * followed by entries without a deadline.
 */
export function compareByUrgentDate(dateA: string, dateB: string): number {
  const validA = isIsoDateValid(dateA);
  const validB = isIsoDateValid(dateB);
  if (validA && validB) return dateA.trim().localeCompare(dateB.trim());
  if (validA) return -1;
  if (validB) return 1;
  return 0;
}

function resolveCategoryCompletionState(doneCount: number, totalCount: number): CategoryCompletionState {
  if (totalCount === 0) return 'Kosong';
  return doneCount === totalCount ? 'Selesai' : 'Belum';
}

function formatCoupleName(groomName: string, brideName: string): string {
  const groom = sanitizePdfText(groomName);
  const bride = sanitizePdfText(brideName);
  if (groom && bride) return `${groom} & ${bride}`;
  if (groom) return groom;
  if (bride) return bride;
  return EMPTY_PDF_VALUE;
}

function formatDaysRemainingParts(daysRemaining: number | null): {
  numberText: string;
  captionText: string;
  fullLabel: string;
} {
  if (daysRemaining === null) {
    return {
      numberText: EMPTY_PDF_VALUE,
      captionText: 'Tanggal pernikahan belum ditentukan',
      fullLabel: EMPTY_PDF_VALUE,
    };
  }
  if (daysRemaining === 0) {
    return {
      numberText: 'Hari H',
      captionText: 'Acara berlangsung hari ini',
      fullLabel: 'Hari H',
    };
  }
  if (daysRemaining > 0) {
    return {
      numberText: `${daysRemaining}`,
      captionText: 'hari menuju acara',
      fullLabel: `${daysRemaining} hari menuju acara`,
    };
  }
  return {
    numberText: `+${Math.abs(daysRemaining)}`,
    captionText: 'hari setelah acara',
    fullLabel: `${Math.abs(daysRemaining)} hari setelah acara`,
  };
}

function buildDeadlineStatus(isoDate: string, referenceDate: Date): {
  dateLabel: string;
  statusLabel: string;
  isOverdue: boolean;
} {
  const clean = isoDate.trim();
  if (!isIsoDateValid(clean)) {
    return {
      dateLabel: EMPTY_PDF_VALUE,
      statusLabel: 'Belum selesai',
      isOverdue: false,
    };
  }
  const overdue = isIsoDateOverdue(clean, referenceDate);
  const todayIso = getReferenceIsoDate(referenceDate);
  const statusLabel = overdue
    ? 'Lewat batas waktu'
    : clean === todayIso
    ? 'Hari ini'
    : 'Belum selesai';
  return {
    dateLabel: formatDateID(clean),
    statusLabel,
    isOverdue: overdue,
  };
}

export function buildWeddingPdfReportData(
  state: PlannerState,
  accent: AccentId,
  exportedAt: Date = new Date()
): WeddingPdfReportData {
  const theme = getPdfAccentTheme(accent);
  const daysRemaining = calculateDaysRemaining(state.profile.weddingDate, exportedAt);
  const daysParts = formatDaysRemainingParts(daysRemaining);
  const overall = computeOverallProgress(state);
  const budgetSummary = computeBudgetSummary(
    state.profile.weddingBudget,
    state.budgetItems,
    state.budgetCategories
  );
  const seserahanSummary = computeSeserahanSummary(
    state.profile.seserahanBudget,
    state.seserahanItems,
    state.seserahanCategories
  );
  const guestSummary = computeGuestSummary(state.guests);
  const kuaSummary = computeKuaSummary(state.kuaRequirements, state.kuaWorkflowSteps);
  const maharSummary = computeMaharSummary(state.maharItems);
  const vendorSummary = computeVendorSummary(state.vendors);

  const header: PdfHeaderSummary = {
    coupleName: formatCoupleName(state.profile.groomName, state.profile.brideName),
    weddingDateLabel: isIsoDateValid(state.profile.weddingDate)
      ? formatDateID(state.profile.weddingDate, true)
      : EMPTY_PDF_VALUE,
    daysRemainingNumber: daysParts.numberText,
    daysRemainingCaption: daysParts.captionText,
    daysRemainingLabel: daysParts.fullLabel,
    overallPercent: overall.percent,
    completedUnits: overall.completedUnits,
    totalUnits: overall.totalUnits,
    exportedAtLabel: formatExportTimestampID(exportedAt),
    filename: buildPdfFilename(exportedAt),
  };

  const pendingTasksSorted = state.tasks
    .filter((t) => !t.completed)
    .sort((a, b) => compareByUrgentDate(a.dueDate, b.dueDate));
  const completedTasks = state.tasks.filter((t) => t.completed);
  const MAX_PENDING_TASKS = 5;
  const MAX_DONE_TASKS = 4;

  const checklistCompletedRows: PdfPrepDoneRow[] = completedTasks
    .slice(0, MAX_DONE_TASKS)
    .map((t) => ({
      title: sanitizePdfText(t.title) || EMPTY_PDF_VALUE,
      meta: sanitizePdfText(`${t.category || 'Umum'} (${formatPicLabel(t.pic)})`),
    }));

  const checklist: PdfPrepModuleSummary = {
    doneCount: completedTasks.length,
    pendingCount: pendingTasksSorted.length,
    totalCount: state.tasks.length,
    percent:
      state.tasks.length > 0
        ? Math.round((completedTasks.length / state.tasks.length) * 100)
        : 0,
    pendingRows: pendingTasksSorted.slice(0, MAX_PENDING_TASKS).map((task) => {
      const deadline = buildDeadlineStatus(task.dueDate, exportedAt);
      return {
        title: sanitizePdfText(task.title) || EMPTY_PDF_VALUE,
        meta: sanitizePdfText(`${task.category || 'Umum'} - PJ ${formatPicLabel(task.pic)}`),
        dateLabel: deadline.dateLabel,
        statusLabel: deadline.statusLabel,
        isOverdue: deadline.isOverdue,
      };
    }),
    pendingOverflowCount: Math.max(0, pendingTasksSorted.length - MAX_PENDING_TASKS),
    completedRows: checklistCompletedRows,
    completedTitles: checklistCompletedRows.map((r) => r.title),
    completedOverflowCount: Math.max(0, completedTasks.length - MAX_DONE_TASKS),
  };

  const pendingEventsSorted = state.timelineEvents
    .filter((ev) => !ev.completed)
    .sort((a, b) => compareByUrgentDate(a.date, b.date));
  const completedEvents = state.timelineEvents.filter((ev) => ev.completed);
  const MAX_PENDING_EVENTS = 5;
  const MAX_DONE_EVENTS = 4;

  const timelineCompletedRows: PdfPrepDoneRow[] = completedEvents
    .slice(0, MAX_DONE_EVENTS)
    .map((ev) => ({
      title: sanitizePdfText(ev.title) || EMPTY_PDF_VALUE,
      meta: sanitizePdfText(`${ev.phase || 'Jadwal Persiapan'} (${formatPicLabel(ev.pic)})`),
    }));

  const timeline: PdfPrepModuleSummary = {
    doneCount: completedEvents.length,
    pendingCount: pendingEventsSorted.length,
    totalCount: state.timelineEvents.length,
    percent:
      state.timelineEvents.length > 0
        ? Math.round((completedEvents.length / state.timelineEvents.length) * 100)
        : 0,
    pendingRows: pendingEventsSorted.slice(0, MAX_PENDING_EVENTS).map((ev) => {
      const deadline = buildDeadlineStatus(ev.date, exportedAt);
      return {
        title: sanitizePdfText(ev.title) || EMPTY_PDF_VALUE,
        meta: sanitizePdfText(`${ev.phase || 'Jadwal Persiapan'} - PJ ${formatPicLabel(ev.pic)}`),
        dateLabel: deadline.dateLabel,
        statusLabel: deadline.statusLabel,
        isOverdue: deadline.isOverdue,
      };
    }),
    pendingOverflowCount: Math.max(0, pendingEventsSorted.length - MAX_PENDING_EVENTS),
    completedRows: timelineCompletedRows,
    completedTitles: timelineCompletedRows.map((r) => r.title),
    completedOverflowCount: Math.max(0, completedEvents.length - MAX_DONE_EVENTS),
  };

  const allKuaPendingItems: PdfKuaHighlightItem[] = [
    ...state.kuaWorkflowSteps
      .filter((s) => !s.done)
      .sort((a, b) => a.stepNumber - b.stepNumber)
      .map((s) => ({
        tag: `Alur ${formatGuestSideLabel(s.side)} #${s.stepNumber}`,
        label: truncateText(s.title, 62),
      })),
    ...state.kuaRequirements
      .filter((r) => !r.done)
      .sort((a, b) => a.order - b.order)
      .map((r) => ({
        tag: `Berkas ${formatGuestSideLabel(r.side)}`,
        label: truncateText(r.label, 62),
      })),
  ];

  const allKuaCompletedItems: PdfKuaHighlightItem[] = [
    ...state.kuaWorkflowSteps
      .filter((s) => s.done)
      .sort((a, b) => a.stepNumber - b.stepNumber)
      .map((s) => ({
        tag: `Alur ${formatGuestSideLabel(s.side)} #${s.stepNumber}`,
        label: truncateText(s.title, 62),
      })),
    ...state.kuaRequirements
      .filter((r) => r.done)
      .sort((a, b) => a.order - b.order)
      .map((r) => ({
        tag: `Berkas ${formatGuestSideLabel(r.side)}`,
        label: truncateText(r.label, 62),
      })),
  ];

  const kuaTotalCount =
    kuaSummary.cpwTotalCount + kuaSummary.cppTotalCount + kuaSummary.workflowTotalCount;
  const kuaDoneCount =
    kuaSummary.cpwDoneCount + kuaSummary.cppDoneCount + kuaSummary.workflowDoneCount;
  const MAX_KUA_COLUMN_ITEMS = 4;

  const kuaPendingSlice = allKuaPendingItems.slice(0, MAX_KUA_COLUMN_ITEMS);
  const kuaCompletedSlice = allKuaCompletedItems.slice(0, MAX_KUA_COLUMN_ITEMS);

  const kua: PdfKuaSummary = {
    overallPercent: kuaSummary.overallCompletionPercent,
    doneCount: kuaDoneCount,
    pendingCount: Math.max(0, kuaTotalCount - kuaDoneCount),
    totalCount: kuaTotalCount,
    cpwDone: kuaSummary.cpwDoneCount,
    cpwTotal: kuaSummary.cpwTotalCount,
    cppDone: kuaSummary.cppDoneCount,
    cppTotal: kuaSummary.cppTotalCount,
    workflowDone: kuaSummary.workflowDoneCount,
    workflowTotal: kuaSummary.workflowTotalCount,
    combinedCostLabel: formatIDR(kuaSummary.combinedCost),
    pendingItems: kuaPendingSlice,
    pendingHighlights: kuaPendingSlice.map((item) => `${item.tag}: ${item.label}`),
    pendingOverflowCount: Math.max(0, allKuaPendingItems.length - MAX_KUA_COLUMN_ITEMS),
    completedItems: kuaCompletedSlice,
    completedHighlights: kuaCompletedSlice.map((item) => `${item.tag}: ${item.label}`),
    completedOverflowCount: Math.max(0, allKuaCompletedItems.length - MAX_KUA_COLUMN_ITEMS),
  };

  const categoryLabelById = new Map(
    state.budgetCategories.map((c) => [c.id, sanitizePdfText(c.label)])
  );

  const unpaidItemsSorted = state.budgetItems
    .filter((item) => computeBudgetItemBalance(item.realisasi, item.dpLunas).state === 'sisa')
    .sort((a, b) => compareByUrgentDate(a.deadline, b.deadline));
  const MAX_UPCOMING_PAYMENTS = 5;

  const hasTarget = state.profile.weddingBudget > 0;
  const budgetUsagePercent = hasTarget
    ? Math.min(100, Math.round((budgetSummary.totalRealisasi / state.profile.weddingBudget) * 100))
    : 0;
  const paidPercent =
    budgetSummary.totalRealisasi > 0
      ? Math.min(100, Math.round((budgetSummary.totalDpLunas / budgetSummary.totalRealisasi) * 100))
      : 0;

  const budgetCategoryRows: PdfBudgetCategoryRow[] = budgetSummary.categories.map((cat) => {
    const sharePercent =
      budgetSummary.totalRealisasi > 0
        ? Math.round((cat.totalRealisasi / budgetSummary.totalRealisasi) * 100)
        : 0;
    const statusLabel = resolveCategoryCompletionState(cat.doneCount, cat.items.length);
    return {
      order: cat.order,
      label: sanitizePdfText(cat.label),
      doneCount: cat.doneCount,
      totalCount: cat.items.length,
      statusLabel,
      perkiraanLabel: formatIDR(cat.totalBudget),
      realisasiLabel: formatIDR(cat.totalRealisasi),
      dibayarLabel: formatIDR(cat.totalDpLunas),
      sisaLabel: formatIDR(cat.totalSisaPembayaran),
      sharePercent,
    };
  });

  const finance: PdfFinanceSummary = {
    hasTarget,
    targetLabel: hasTarget ? formatIDR(state.profile.weddingBudget) : EMPTY_PDF_VALUE,
    perkiraanLabel: formatIDR(budgetSummary.totalBudgetItems),
    realisasiLabel: formatIDR(budgetSummary.totalRealisasi),
    sudahDibayarLabel: formatIDR(budgetSummary.totalDpLunas),
    sisaPembayaranLabel: formatIDR(budgetSummary.totalSisaPembayaran),
    sisaAnggaranLabel: hasTarget ? formatIDR(budgetSummary.sisaAnggaran) : EMPTY_PDF_VALUE,
    isOverBudget: budgetSummary.isOverBudget,
    budgetUsagePercent,
    paidPercent,
    doneItemsCount: budgetSummary.doneItemsCount,
    totalItemsCount: budgetSummary.totalItemsCount,
    categoriesDoneCount: budgetCategoryRows.filter((c) => c.statusLabel === 'Selesai').length,
    categoriesPendingCount: budgetCategoryRows.filter((c) => c.statusLabel === 'Belum').length,
    categoriesEmptyCount: budgetCategoryRows.filter((c) => c.statusLabel === 'Kosong').length,
    categoryRows: budgetCategoryRows,
    upcomingPayments: unpaidItemsSorted.slice(0, MAX_UPCOMING_PAYMENTS).map((item) => {
      const bal = computeBudgetItemBalance(item.realisasi, item.dpLunas);
      const deadline = buildDeadlineStatus(item.deadline, exportedAt);
      return {
        name: sanitizePdfText(item.name) || EMPTY_PDF_VALUE,
        categoryLabel: categoryLabelById.get(item.categoryId) || EMPTY_PDF_VALUE,
        deadlineLabel: deadline.dateLabel,
        remainingLabel: formatIDR(bal.remaining),
        statusLabel: deadline.isOverdue
          ? 'Lewat jatuh tempo'
          : isIsoDateValid(item.deadline)
          ? 'Menunggu lunas'
          : 'Tanpa jatuh tempo',
        isOverdue: deadline.isOverdue,
      };
    }),
    upcomingPaymentsOverflowCount: Math.max(0, unpaidItemsSorted.length - MAX_UPCOMING_PAYMENTS),
  };

  // Aggregate counts only; never expose individual guest names in exported PDF.
  const guests: PdfGuestSummary = {
    hasGuests: guestSummary.totalTamuEntries > 0,
    totalInvitations: guestSummary.totalTamuEntries,
    sentCount: guestSummary.terkirim,
    unsentCount: guestSummary.belumTerkirim,
    seatsNeeded: guestSummary.kursiDibutuhkan,
    sentPercent: Math.round(guestSummary.terkirimPercent),
    printedCount: guestSummary.undanganCetak,
    digitalCount: guestSummary.undanganDigital,
    cpwSeats: guestSummary.cpwSeats,
    cppSeats: guestSummary.cppSeats,
  };

  const cancelledVendors = state.vendors.filter((v) => v.dealStatus === 'Batal').length;
  const activeVendorsCount = state.vendors.length - cancelledVendors;
  const pendingVendorsCount = Math.max(0, activeVendorsCount - vendorSummary.dealCount);

  const seserahanCategoryRows: PdfSeserahanCategoryRow[] = seserahanSummary.categories.map(
    (cat) => ({
      order: cat.order,
      label: sanitizePdfText(cat.label),
      doneCount: cat.doneCount,
      totalCount: cat.items.length,
      statusLabel: resolveCategoryCompletionState(cat.doneCount, cat.items.length),
      realisasiLabel: formatIDR(cat.totalRealisasi),
    })
  );

  const others: PdfOthersSummary = {
    vendor: {
      hasData: state.vendors.length > 0,
      totalCount: state.vendors.length,
      dealCount: vendorSummary.dealCount,
      pendingCount: pendingVendorsCount,
      cancelledCount: cancelledVendors,
      percent:
        activeVendorsCount > 0
          ? Math.round((vendorSummary.dealCount / activeVendorsCount) * 100)
          : 0,
      totalAgreedLabel: formatIDR(vendorSummary.totalAgreed),
      totalDepositLabel: formatIDR(vendorSummary.totalDeposit),
      totalRemainingLabel: formatIDR(vendorSummary.totalRemaining),
    },
    seserahan: {
      hasData: state.seserahanItems.length > 0 || state.profile.seserahanBudget > 0,
      targetLabel:
        state.profile.seserahanBudget > 0
          ? formatIDR(state.profile.seserahanBudget)
          : EMPTY_PDF_VALUE,
      realisasiLabel: formatIDR(seserahanSummary.totalRealisasi),
      doneCount: seserahanSummary.doneCount,
      pendingCount: Math.max(0, seserahanSummary.totalCount - seserahanSummary.doneCount),
      totalCount: seserahanSummary.totalCount,
      percent:
        seserahanSummary.totalCount > 0
          ? Math.round((seserahanSummary.doneCount / seserahanSummary.totalCount) * 100)
          : 0,
      categoriesDoneCount: seserahanCategoryRows.filter((c) => c.statusLabel === 'Selesai').length,
      categoriesPendingCount: seserahanCategoryRows.filter((c) => c.statusLabel === 'Belum').length,
      categoryRows: seserahanCategoryRows,
    },
    mahar: {
      hasData: state.maharItems.length > 0,
      anggaranLabel: formatIDR(maharSummary.totalAnggaran),
      realisasiLabel: formatIDR(maharSummary.totalRealisasi),
      doneCount: maharSummary.doneCount,
      pendingCount: Math.max(0, maharSummary.totalCount - maharSummary.doneCount),
      totalCount: maharSummary.totalCount,
      percent:
        maharSummary.totalCount > 0
          ? Math.round((maharSummary.doneCount / maharSummary.totalCount) * 100)
          : 0,
    },
  };

  return {
    theme,
    header,
    preparation: {
      checklist,
      timeline,
      kua,
    },
    finance,
    guests,
    others,
  };
}
