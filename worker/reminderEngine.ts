import {
  AppsScriptDigestPayload,
  RawBudgetDoc,
  RawTaskDoc,
  RawTimelineDoc,
  RawVendorDoc,
  ReminderEntry,
  ReminderUrgency,
  WorkspaceProfileDoc,
} from './types';

export const DEFAULT_TIMEZONE = 'Asia/Jakarta';
export const TEST_EMAIL_COOLDOWN_MS = 60_000;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const URGENCY_RANK: Record<ReminderUrgency, number> = {
  overdue: 0,
  h0: 1,
  h1: 2,
  h3: 3,
  h7: 4,
};

export function normalizeWorkerEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function parseWorkerAllowedEmails(raw: string | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const clean = normalizeWorkerEmail(part);
    if (!clean || !clean.includes('@') || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
  }
  return result;
}

export function isWorkerEmailAllowed(
  email: string | null | undefined,
  emailVerified: boolean | undefined,
  allowedEmails: string[]
): boolean {
  if (!emailVerified) return false;
  const clean = normalizeWorkerEmail(email);
  if (!clean) return false;
  return allowedEmails.includes(clean);
}

/**
 * Formats a Date into YYYY-MM-DD in the specified IANA timezone (default Asia/Jakarta / WIB).
 */
export function getDateStringInTimeZone(now: Date, timeZone = DEFAULT_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function formatJakartaTimestamp(now: Date, timeZone = DEFAULT_TIMEZONE): string {
  const formatted = new Intl.DateTimeFormat('id-ID', {
    timeZone,
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  return `${formatted} WIB`;
}

/**
 * Exact calendar day difference: (targetIso - baseIso) in whole days.
 * Returns null if either date is not valid YYYY-MM-DD.
 */
export function diffCalendarDays(targetIso: string, baseIso: string): number | null {
  if (!ISO_DATE_RE.test(targetIso) || !ISO_DATE_RE.test(baseIso)) return null;
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const [by, bm, bd] = baseIso.split('-').map(Number);
  const targetMs = Date.UTC(ty, tm - 1, td);
  const baseMs = Date.UTC(by, bm - 1, bd);
  if (Number.isNaN(targetMs) || Number.isNaN(baseMs)) return null;
  return Math.round((targetMs - baseMs) / 86_400_000);
}

export interface ReminderScheduleDecision {
  notify: boolean;
  diffDays: number;
  urgency: ReminderUrgency;
  urgencyLabel: string;
}

/**
 * Determines whether an unfinished item with `dueDateIso` should be included in today's WIB digest.
 * - Upcoming & Today: H-7, H-3, H-1, Hari H (skipped if already notified today via `lastNotifiedDate === todayIso`).
 * - Overdue (`diffDays < 0`): reminded once per week (`!lastNotifiedDate` or >= 7 days since `lastNotifiedDate`).
 */
export function evaluateReminderSchedule(
  dueDateIso: string,
  todayIso: string,
  lastNotifiedDate?: string
): ReminderScheduleDecision | null {
  const diffDays = diffCalendarDays(dueDateIso, todayIso);
  if (diffDays === null) return null;

  const cleanLast = (lastNotifiedDate ?? '').trim();

  if (diffDays === 7 || diffDays === 3 || diffDays === 1 || diffDays === 0) {
    const urgency: ReminderUrgency =
      diffDays === 0 ? 'h0' : diffDays === 1 ? 'h1' : diffDays === 3 ? 'h3' : 'h7';
    const urgencyLabel = diffDays === 0 ? 'Hari H' : `H-${diffDays}`;
    const alreadyNotifiedToday = cleanLast === todayIso;
    return {
      notify: !alreadyNotifiedToday,
      diffDays,
      urgency,
      urgencyLabel,
    };
  }

  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    const urgencyLabel = `Lewat ${overdueDays} hari`;
    if (!cleanLast || !ISO_DATE_RE.test(cleanLast)) {
      return { notify: true, diffDays, urgency: 'overdue', urgencyLabel };
    }
    const daysSinceLast = diffCalendarDays(todayIso, cleanLast);
    const shouldRemindWeekly = daysSinceLast === null || daysSinceLast >= 7;
    return {
      notify: shouldRemindWeekly,
      diffDays,
      urgency: 'overdue',
      urgencyLabel,
    };
  }

  return null;
}

export interface DailyReminderPlan {
  todayWib: string;
  entries: ReminderEntry[];
  docPathsToMark: string[];
  summary: AppsScriptDigestPayload['summary'];
}

function formatWorkerPicLabel(pic: string): string {
  if (pic === 'CPW') return 'Pihak Wanita';
  if (pic === 'CPP') return 'Pihak Pria';
  return pic;
}

export function buildDailyReminderPlan(input: {
  now: Date;
  timeZone?: string;
  tasks: RawTaskDoc[];
  timelineEvents: RawTimelineDoc[];
  budgetItems: RawBudgetDoc[];
  vendors: RawVendorDoc[];
}): DailyReminderPlan {
  const todayWib = getDateStringInTimeZone(input.now, input.timeZone ?? DEFAULT_TIMEZONE);
  const entries: ReminderEntry[] = [];

  for (const task of input.tasks) {
    if (task.status === 'Selesai') continue;
    const decision = evaluateReminderSchedule(task.deadline, todayWib, task.lastNotifiedDate);
    if (!decision?.notify) continue;
    const detailParts = [
      task.category ? `Kategori: ${task.category}` : '',
      task.pic ? `PJ: ${formatWorkerPicLabel(task.pic)}` : '',
      task.priority ? `Prioritas: ${task.priority}` : '',
      task.notes || '',
    ].filter(Boolean);
    entries.push({
      key: `task:${task.id}`,
      sourceType: 'tugas',
      categoryLabel: 'Daftar Tugas',
      title: task.title || 'Tugas Persiapan',
      dueDate: task.deadline,
      diffDays: decision.diffDays,
      urgency: decision.urgency,
      urgencyLabel: decision.urgencyLabel,
      statusLabel: task.status || 'Belum',
      detail: detailParts.join(' · '),
      docPaths: [task.docPath],
    });
  }

  for (const event of input.timelineEvents) {
    if (event.status === 'Selesai') continue;
    const decision = evaluateReminderSchedule(event.targetDate, todayWib, event.lastNotifiedDate);
    if (!decision?.notify) continue;
    const detailParts = [
      event.phase ? `Fase: ${event.phase}` : '',
      event.pic ? `PJ: ${formatWorkerPicLabel(event.pic)}` : '',
      event.notes || '',
    ].filter(Boolean);
    entries.push({
      key: `timeline:${event.id}`,
      sourceType: 'linimasa',
      categoryLabel: 'Jadwal Persiapan',
      title: event.title || 'Agenda Jadwal Persiapan',
      dueDate: event.targetDate,
      diffDays: decision.diffDays,
      urgency: decision.urgency,
      urgencyLabel: decision.urgencyLabel,
      statusLabel: event.status || 'Belum',
      detail: detailParts.join(' · '),
      docPaths: [event.docPath],
    });
  }

  // Index synced vendorId + deadline so matching vendor records are not duplicated in the digest.
  const budgetByVendorAndDate = new Map<string, ReminderEntry>();
  for (const item of input.budgetItems) {
    if (item.status === 'Done' || item.status === 'Lunas') continue;
    const decision = evaluateReminderSchedule(item.deadline, todayWib, item.lastNotifiedDate);
    if (!decision?.notify) continue;
    const targetAmount = item.realisasi > 0 ? item.realisasi : item.budget;
    const remaining = Math.max(0, targetAmount - item.dpLunas);
    const detailParts = [
      item.categoryId ? `Kategori: ${item.categoryId.toUpperCase()}` : '',
      item.notes || '',
    ].filter(Boolean);

    const entry: ReminderEntry = {
      key: `budget:${item.id}`,
      sourceType: 'anggaran',
      categoryLabel: 'Jatuh Tempo Anggaran',
      title: item.name || 'Rincian Biaya',
      dueDate: item.deadline,
      diffDays: decision.diffDays,
      urgency: decision.urgency,
      urgencyLabel: decision.urgencyLabel,
      statusLabel: item.status || 'Belum',
      detail: detailParts.join(' · '),
      amountRemaining: remaining > 0 ? remaining : undefined,
      docPaths: [item.docPath],
    };
    entries.push(entry);
    if (item.vendorId) {
      budgetByVendorAndDate.set(`${item.vendorId}|${item.deadline}`, entry);
    }
  }

  for (const vendor of input.vendors) {
    if (vendor.dealStatus === 'Batal') continue;
    if (vendor.agreedPrice > 0 && vendor.deposit >= vendor.agreedPrice) continue;
    const decision = evaluateReminderSchedule(
      vendor.paymentDeadline,
      todayWib,
      vendor.lastNotifiedDate
    );
    if (!decision?.notify) continue;

    const dedupeKey = `${vendor.id}|${vendor.paymentDeadline}`;
    const existingBudgetEntry = budgetByVendorAndDate.get(dedupeKey);
    if (existingBudgetEntry) {
      if (!existingBudgetEntry.docPaths.includes(vendor.docPath)) {
        existingBudgetEntry.docPaths.push(vendor.docPath);
      }
      if (vendor.contact && !existingBudgetEntry.detail.includes(vendor.contact)) {
        existingBudgetEntry.detail = [
          existingBudgetEntry.detail,
          `Kontak: ${vendor.contact}`,
        ]
          .filter(Boolean)
          .join(' · ');
      }
      continue;
    }

    const remaining = Math.max(0, vendor.agreedPrice - vendor.deposit);
    const detailParts = [
      vendor.categoryId ? `Kategori: ${vendor.categoryId.toUpperCase()}` : '',
      vendor.contact ? `Kontak: ${vendor.contact}` : '',
      vendor.notes || '',
    ].filter(Boolean);

    entries.push({
      key: `vendor:${vendor.id}`,
      sourceType: 'vendor',
      categoryLabel: 'Jatuh Tempo Vendor',
      title: vendor.name || 'Vendor Pernikahan',
      dueDate: vendor.paymentDeadline,
      diffDays: decision.diffDays,
      urgency: decision.urgency,
      urgencyLabel: decision.urgencyLabel,
      statusLabel: vendor.dealStatus || 'Deal',
      detail: detailParts.join(' · '),
      amountRemaining: remaining > 0 ? remaining : undefined,
      docPaths: [vendor.docPath],
    });
  }

  entries.sort((a, b) => {
    const rankDiff = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
    if (rankDiff !== 0) return rankDiff;
    if (a.diffDays !== b.diffDays) return a.diffDays - b.diffDays;
    return a.title.localeCompare(b.title, 'id');
  });

  const docPathSet = new Set<string>();
  const summary: AppsScriptDigestPayload['summary'] = {
    total: entries.length,
    overdue: 0,
    h0: 0,
    h1: 0,
    h3: 0,
    h7: 0,
  };

  for (const entry of entries) {
    summary[entry.urgency] += 1;
    for (const p of entry.docPaths) {
      if (p) docPathSet.add(p);
    }
  }

  return {
    todayWib,
    entries,
    docPathsToMark: Array.from(docPathSet),
    summary,
  };
}

export function buildCoupleDisplayName(profile: WorkspaceProfileDoc | null | undefined): string {
  const groom = (profile?.groomName ?? '').trim();
  const bride = (profile?.brideName ?? '').trim();
  if (groom && bride) return `${groom} & ${bride}`;
  if (groom || bride) return groom || bride;
  return 'WeddingPlanner';
}

export function evaluateTestEmailCooldown(
  lastTestEmailAtMs: number | null,
  nowMs: number,
  cooldownMs = TEST_EMAIL_COOLDOWN_MS
): { allowed: boolean; retryAfterSeconds: number } {
  if (lastTestEmailAtMs === null || !Number.isFinite(lastTestEmailAtMs)) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  const elapsed = nowMs - lastTestEmailAtMs;
  if (elapsed >= cooldownMs) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  const remainingMs = Math.max(0, cooldownMs - elapsed);
  return {
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
  };
}

/**
 * Strictly validates that the Apps Script Web App response confirms email delivery (`success: true`).
 * Prevents updating `lastNotifiedDate` when Google Apps Script returns an HTML error page or `success: false`.
 */
export function isAppsScriptSuccessResponse(parsedBody: unknown): boolean {
  return (
    typeof parsedBody === 'object' &&
    parsedBody !== null &&
    (parsedBody as { success?: unknown }).success === true
  );
}

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  if (!ISO_DATE_RE.test(baseIso)) return baseIso;
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildSampleDailyDigest(todayWib: string): {
  summary: AppsScriptDigestPayload['summary'];
  items: AppsScriptDigestPayload['items'];
} {
  const items: AppsScriptDigestPayload['items'] = [
    {
      sourceType: 'vendor',
      categoryLabel: 'Jatuh Tempo Vendor',
      title: 'Pelunasan Dekorasi Pelaminan',
      dueDate: shiftIsoDate(todayWib, -3),
      diffDays: -3,
      urgency: 'overdue',
      urgencyLabel: 'Lewat 3 hari',
      statusLabel: 'Deal',
      detail: 'Kategori: DEKORASI · Kontak: 0812-3456-7890 · Konfirmasi warna bunga',
      amountRemaining: 8_500_000,
    },
    {
      sourceType: 'anggaran',
      categoryLabel: 'Jatuh Tempo Anggaran',
      title: 'Pelunasan Gedung Resepsi',
      dueDate: shiftIsoDate(todayWib, 0),
      diffDays: 0,
      urgency: 'h0',
      urgencyLabel: 'Hari H',
      statusLabel: 'On Progress',
      detail: 'Kategori: TEMPAT · Transfer pelunasan tahap akhir',
      amountRemaining: 15_000_000,
    },
    {
      sourceType: 'tugas',
      categoryLabel: 'Daftar Tugas',
      title: 'Fitting baju akad & resepsi',
      dueDate: shiftIsoDate(todayWib, 1),
      diffDays: 1,
      urgency: 'h1',
      urgencyLabel: 'H-1',
      statusLabel: 'Belum',
      detail: 'Kategori: Busana · PJ: Bersama · Prioritas: Tinggi · Bawa sepatu akad',
    },
    {
      sourceType: 'linimasa',
      categoryLabel: 'Jadwal Persiapan',
      title: 'Technical meeting keluarga & WO',
      dueDate: shiftIsoDate(todayWib, 3),
      diffDays: 3,
      urgency: 'h3',
      urgencyLabel: 'H-3',
      statusLabel: 'Belum',
      detail: 'Fase: H-1 Bulan · PJ: Bersama · Finalisasi rundown acara',
    },
    {
      sourceType: 'tugas',
      categoryLabel: 'Daftar Tugas',
      title: 'Ambil dokumen pengantar KUA dari kelurahan',
      dueDate: shiftIsoDate(todayWib, 7),
      diffDays: 7,
      urgency: 'h7',
      urgencyLabel: 'H-7',
      statusLabel: 'Belum',
      detail: 'Kategori: Berkas KUA · PJ: Pihak Pria · Prioritas: Sedang',
    },
  ];

  return {
    summary: { total: items.length, overdue: 1, h0: 1, h1: 1, h3: 1, h7: 1 },
    items,
  };
}
