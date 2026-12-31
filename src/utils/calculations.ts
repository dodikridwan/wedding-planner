import {
  BudgetCategoryId,
  BudgetCategoryMeta,
  BudgetItem,
  ChecklistTask,
  GuestItem,
  GuestSide,
  KuaRequirementItem,
  KuaWorkflowStep,
  MaharItem,
  PicRole,
  PlannerState,
  SeserahanCategoryId,
  SeserahanCategoryMeta,
  SeserahanItem,
  TimelineEvent,
  VendorItem,
} from '../types/planner';
import { BUDGET_CATEGORIES, SESERAHAN_CATEGORIES } from '../data/templateData';

const MONTHS_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

const MONTHS_ID_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function formatGuestSideLabel(side: GuestSide): string {
  return side === 'CPW' ? 'Pihak Wanita' : 'Pihak Pria';
}

export function formatPicLabel(pic: PicRole | string): string {
  if (pic === 'CPW') return 'Pihak Wanita';
  if (pic === 'CPP') return 'Pihak Pria';
  return pic;
}

/**
 * Formats a numeric IDR value, e.g. Rp10.000.000 or -Rp16.650.000.
 */
export function formatIDR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const isNegative = safe < 0;
  const formatted = Math.abs(safe)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${isNegative ? '-' : ''}Rp${formatted}`;
}

/**
 * Formats an ISO YYYY-MM-DD date string to Indonesian display format (e.g. "24 Des 2026").
 */
export function formatDateID(isoDate: string, fullMonth = false): string {
  if (!isoDate) return 'Belum ditentukan';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return isoDate;
  const monthName = fullMonth ? MONTHS_ID_FULL[monthIdx] : MONTHS_ID[monthIdx];
  return `${day} ${monthName} ${year}`;
}

export function calculateDaysRemaining(
  weddingDate: string,
  referenceDate: Date = new Date()
): number | null {
  if (!weddingDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(weddingDate.trim());
  if (!match) return null;
  const targetUtc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const refUtc = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  return Math.round((targetUtc - refUtc) / (1000 * 60 * 60 * 24));
}

export interface PaymentBalanceResult {
  remaining: number;
  label: string;
  state: 'unpaid-empty' | 'lunas' | 'sisa';
}

export function computeBudgetItemBalance(realisasi: number, dpLunas: number): PaymentBalanceResult {
  const safeRealisasi = Math.max(0, Number.isFinite(realisasi) ? realisasi : 0);
  const safeDp = Math.max(0, Number.isFinite(dpLunas) ? dpLunas : 0);

  if (safeRealisasi === 0 && safeDp === 0) {
    return { remaining: 0, label: 'Belum ditentukan', state: 'unpaid-empty' };
  }
  const diff = safeRealisasi - safeDp;
  if (diff <= 0) {
    return { remaining: 0, label: 'Lunas', state: 'lunas' };
  }
  return { remaining: diff, label: `Sisa ${formatIDR(diff)}`, state: 'sisa' };
}

export interface BudgetCategorySummary {
  categoryId: BudgetCategoryId;
  order: number;
  label: string;
  items: BudgetItem[];
  totalBudget: number;
  totalRealisasi: number;
  totalDpLunas: number;
  totalSisaPembayaran: number;
  doneCount: number;
  allDone: boolean;
}

export interface BudgetOverallSummary {
  anggaranWedding: number;
  totalBudgetItems: number;
  totalRealisasi: number;
  sisaAnggaran: number;
  isOverBudget: boolean;
  totalDpLunas: number;
  totalSisaPembayaran: number;
  doneItemsCount: number;
  totalItemsCount: number;
  categories: BudgetCategorySummary[];
}

export function computeBudgetSummary(
  anggaranWedding: number,
  items: BudgetItem[],
  categoryDefs: BudgetCategoryMeta[] = BUDGET_CATEGORIES
): BudgetOverallSummary {
  const safeTarget = Math.max(0, Number.isFinite(anggaranWedding) ? anggaranWedding : 0);
  const categories: BudgetCategorySummary[] = categoryDefs.map((cat) => {
    const catItems = items.filter((item) => item.categoryId === cat.id);
    const totalBudget = catItems.reduce((sum, i) => sum + Math.max(0, i.budget), 0);
    const totalRealisasi = catItems.reduce((sum, i) => sum + Math.max(0, i.realisasi), 0);
    const totalDpLunas = catItems.reduce((sum, i) => sum + Math.max(0, i.dpLunas), 0);
    const totalSisaPembayaran = catItems.reduce(
      (sum, i) => sum + computeBudgetItemBalance(i.realisasi, i.dpLunas).remaining,
      0
    );
    const doneCount = catItems.filter((i) => i.status === 'Done').length;
    return {
      categoryId: cat.id,
      order: cat.order,
      label: cat.label,
      items: catItems,
      totalBudget,
      totalRealisasi,
      totalDpLunas,
      totalSisaPembayaran,
      doneCount,
      allDone: catItems.length > 0 && doneCount === catItems.length,
    };
  });

  const totalBudgetItems = categories.reduce((sum, c) => sum + c.totalBudget, 0);
  const totalRealisasi = categories.reduce((sum, c) => sum + c.totalRealisasi, 0);
  const totalDpLunas = categories.reduce((sum, c) => sum + c.totalDpLunas, 0);
  const totalSisaPembayaran = categories.reduce((sum, c) => sum + c.totalSisaPembayaran, 0);
  const sisaAnggaran = safeTarget - totalRealisasi;
  const doneItemsCount = items.filter((i) => i.status === 'Done').length;

  return {
    anggaranWedding: safeTarget,
    totalBudgetItems,
    totalRealisasi,
    sisaAnggaran,
    isOverBudget: safeTarget > 0 && sisaAnggaran < 0,
    totalDpLunas,
    totalSisaPembayaran,
    doneItemsCount,
    totalItemsCount: items.length,
    categories,
  };
}

export interface SeserahanCategorySummary {
  categoryId: SeserahanCategoryId;
  order: number;
  label: string;
  items: SeserahanItem[];
  totalAnggaran: number;
  totalRealisasi: number;
  doneCount: number;
}

export interface SeserahanOverallSummary {
  budgetSeserahan: number;
  totalAnggaranItems: number;
  totalRealisasi: number;
  sisaBudget: number;
  isOverBudget: boolean;
  doneCount: number;
  totalCount: number;
  categories: SeserahanCategorySummary[];
}

export function computeSeserahanSummary(
  budgetSeserahan: number,
  items: SeserahanItem[],
  categoryDefs: SeserahanCategoryMeta[] = SESERAHAN_CATEGORIES
): SeserahanOverallSummary {
  const safeTarget = Math.max(0, Number.isFinite(budgetSeserahan) ? budgetSeserahan : 0);
  const categories: SeserahanCategorySummary[] = categoryDefs.map((cat) => {
    const catItems = items.filter((i) => i.categoryId === cat.id);
    const totalAnggaran = catItems.reduce((sum, i) => sum + Math.max(0, i.anggaran), 0);
    const totalRealisasi = catItems.reduce((sum, i) => sum + Math.max(0, i.realisasi), 0);
    const doneCount = catItems.filter((i) => i.status === 'Done').length;
    return {
      categoryId: cat.id,
      order: cat.order,
      label: cat.label,
      items: catItems,
      totalAnggaran,
      totalRealisasi,
      doneCount,
    };
  });

  const totalAnggaranItems = categories.reduce((sum, c) => sum + c.totalAnggaran, 0);
  const totalRealisasi = categories.reduce((sum, c) => sum + c.totalRealisasi, 0);
  const sisaBudget = safeTarget - totalRealisasi;
  const doneCount = items.filter((i) => i.status === 'Done').length;

  return {
    budgetSeserahan: safeTarget,
    totalAnggaranItems,
    totalRealisasi,
    sisaBudget,
    isOverBudget: safeTarget > 0 && sisaBudget < 0,
    doneCount,
    totalCount: items.length,
    categories,
  };
}

export interface GuestSummary {
  totalTamuEntries: number;
  undanganCetak: number;
  undanganDigital: number;
  terkirim: number;
  belumTerkirim: number;
  kursiDibutuhkan: number;
  cpwEntries: number;
  cppEntries: number;
  cpwSeats: number;
  cppSeats: number;
  rsvpHadirSeats: number;
  rsvpMenungguSeats: number;
  rsvpBerhalanganSeats: number;
  terkirimPercent: number;
  belumPercent: number;
}

export function computeGuestSummary(guests: GuestItem[]): GuestSummary {
  const totalTamuEntries = guests.length;
  const undanganCetak = guests.filter((g) => g.jenisUndangan === 'Cetak').length;
  const undanganDigital = guests.filter((g) => g.jenisUndangan === 'Digital').length;
  const terkirim = guests.filter((g) => g.status === 'Terkirim').length;
  const belumTerkirim = guests.filter((g) => g.status === 'Belum').length;
  const kursiDibutuhkan = guests.reduce((sum, g) => sum + Math.max(1, Math.round(g.jumlahTamu || 1)), 0);

  const cpwGuests = guests.filter((g) => g.tamuDari === 'CPW');
  const cppGuests = guests.filter((g) => g.tamuDari === 'CPP');
  const cpwSeats = cpwGuests.reduce((sum, g) => sum + Math.max(1, Math.round(g.jumlahTamu || 1)), 0);
  const cppSeats = cppGuests.reduce((sum, g) => sum + Math.max(1, Math.round(g.jumlahTamu || 1)), 0);

  const rsvpHadirSeats = guests
    .filter((g) => g.rsvpStatus === 'Hadir')
    .reduce((sum, g) => sum + Math.max(1, Math.round(g.jumlahTamu || 1)), 0);
  const rsvpMenungguSeats = guests
    .filter((g) => g.rsvpStatus === 'Menunggu')
    .reduce((sum, g) => sum + Math.max(1, Math.round(g.jumlahTamu || 1)), 0);
  const rsvpBerhalanganSeats = guests
    .filter((g) => g.rsvpStatus === 'Berhalangan')
    .reduce((sum, g) => sum + Math.max(1, Math.round(g.jumlahTamu || 1)), 0);

  const terkirimPercent =
    totalTamuEntries > 0 ? Math.round((terkirim / totalTamuEntries) * 1000) / 10 : 0;
  const belumPercent =
    totalTamuEntries > 0 ? Math.round((belumTerkirim / totalTamuEntries) * 1000) / 10 : 0;

  return {
    totalTamuEntries,
    undanganCetak,
    undanganDigital,
    terkirim,
    belumTerkirim,
    kursiDibutuhkan,
    cpwEntries: cpwGuests.length,
    cppEntries: cppGuests.length,
    cpwSeats,
    cppSeats,
    rsvpHadirSeats,
    rsvpMenungguSeats,
    rsvpBerhalanganSeats,
    terkirimPercent,
    belumPercent,
  };
}

export interface KuaSummary {
  cpwTotalCost: number;
  cppTotalCost: number;
  combinedCost: number;
  cpwDoneCount: number;
  cpwTotalCount: number;
  cppDoneCount: number;
  cppTotalCount: number;
  workflowDoneCount: number;
  workflowTotalCount: number;
  overallCompletionPercent: number;
}

export function computeKuaSummary(
  requirements: KuaRequirementItem[],
  steps: KuaWorkflowStep[]
): KuaSummary {
  const cpwReqs = requirements.filter((r) => r.side === 'CPW');
  const cppReqs = requirements.filter((r) => r.side === 'CPP');

  const cpwTotalCost = cpwReqs.reduce((sum, r) => sum + Math.max(0, r.price), 0);
  const cppTotalCost = cppReqs.reduce((sum, r) => sum + Math.max(0, r.price), 0);
  const cpwDoneCount = cpwReqs.filter((r) => r.done).length;
  const cppDoneCount = cppReqs.filter((r) => r.done).length;
  const workflowDoneCount = steps.filter((s) => s.done).length;

  const totalCheckable = requirements.length + steps.length;
  const totalDone = cpwDoneCount + cppDoneCount + workflowDoneCount;
  const overallCompletionPercent =
    totalCheckable > 0 ? Math.round((totalDone / totalCheckable) * 100) : 0;

  return {
    cpwTotalCost,
    cppTotalCost,
    combinedCost: cpwTotalCost + cppTotalCost,
    cpwDoneCount,
    cpwTotalCount: cpwReqs.length,
    cppDoneCount,
    cppTotalCount: cppReqs.length,
    workflowDoneCount,
    workflowTotalCount: steps.length,
    overallCompletionPercent,
  };
}

export interface MaharSummary {
  totalAnggaran: number;
  totalRealisasi: number;
  selisih: number;
  doneCount: number;
  totalCount: number;
}

export function computeMaharSummary(items: MaharItem[]): MaharSummary {
  const totalAnggaran = items.reduce((sum, i) => sum + Math.max(0, i.anggaran), 0);
  const totalRealisasi = items.reduce((sum, i) => sum + Math.max(0, i.realisasi), 0);
  return {
    totalAnggaran,
    totalRealisasi,
    selisih: totalAnggaran - totalRealisasi,
    doneCount: items.filter((i) => i.status === 'Done').length,
    totalCount: items.length,
  };
}

export interface VendorSummary {
  totalVendors: number;
  dealCount: number;
  totalAgreed: number;
  totalDeposit: number;
  totalRemaining: number;
}

export function computeVendorSummary(vendors: VendorItem[]): VendorSummary {
  const active = vendors.filter((v) => v.dealStatus !== 'Batal');
  const dealCount = vendors.filter((v) => v.dealStatus === 'Deal').length;
  const totalAgreed = active.reduce((sum, v) => sum + Math.max(0, v.agreedPrice), 0);
  const totalDeposit = active.reduce((sum, v) => sum + Math.max(0, v.deposit), 0);
  const totalRemaining = active.reduce(
    (sum, v) => sum + Math.max(0, v.agreedPrice - v.deposit),
    0
  );
  return {
    totalVendors: vendors.length,
    dealCount,
    totalAgreed,
    totalDeposit,
    totalRemaining,
  };
}

export interface OverallProgressSummary {
  percent: number;
  completedUnits: number;
  totalUnits: number;
  upcomingPaymentDeadlines: BudgetItem[];
  upcomingTasks: ChecklistTask[];
  upcomingEvents: TimelineEvent[];
}

export function computeOverallProgress(state: PlannerState): OverallProgressSummary {
  const budgetDone = state.budgetItems.filter((i) => i.status === 'Done').length;
  const seserahanDone = state.seserahanItems.filter((i) => i.status === 'Done').length;
  const kuaDone =
    state.kuaRequirements.filter((r) => r.done).length +
    state.kuaWorkflowSteps.filter((s) => s.done).length;
  const tasksDone = state.tasks.filter((t) => t.completed).length;
  const timelineDone = state.timelineEvents.filter((e) => e.completed).length;
  const maharDone = state.maharItems.filter((m) => m.status === 'Done').length;

  const totalUnits =
    state.budgetItems.length +
    state.seserahanItems.length +
    state.kuaRequirements.length +
    state.kuaWorkflowSteps.length +
    state.tasks.length +
    state.timelineEvents.length +
    state.maharItems.length;

  const completedUnits =
    budgetDone + seserahanDone + kuaDone + tasksDone + timelineDone + maharDone;

  const percent = totalUnits > 0 ? Math.round((completedUnits / totalUnits) * 100) : 0;

  const upcomingPaymentDeadlines = state.budgetItems
    .filter((i) => {
      const bal = computeBudgetItemBalance(i.realisasi, i.dpLunas);
      return bal.state === 'sisa' && Boolean(i.deadline);
    })
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 5);

  const upcomingTasks = state.tasks
    .filter((t) => !t.completed)
    .sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'))
    .slice(0, 5);

  const upcomingEvents = state.timelineEvents
    .filter((e) => !e.completed)
    .sort((a, b) => (a.date || '9999-12-31').localeCompare(b.date || '9999-12-31'))
    .slice(0, 5);

  return {
    percent,
    completedUnits,
    totalUnits,
    upcomingPaymentDeadlines,
    upcomingTasks,
    upcomingEvents,
  };
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}
