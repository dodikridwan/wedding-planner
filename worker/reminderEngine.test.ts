import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCoupleDisplayName,
  buildDailyReminderPlan,
  buildSampleDailyDigest,
  diffCalendarDays,
  evaluateReminderSchedule,
  evaluateTestEmailCooldown,
  getDateStringInTimeZone,
  isAppsScriptSuccessResponse,
  isWorkerEmailAllowed,
  parseWorkerAllowedEmails,
} from './reminderEngine';

describe('worker/reminderEngine: Asia/Jakarta date math', () => {
  it('computes Asia/Jakarta date correctly across UTC midnight boundary', () => {
    // 2028-05-10T18:30:00Z is already 2028-05-11 01:30 WIB (UTC+7)
    const utcLateEvening = new Date('2028-05-10T18:30:00Z');
    assert.equal(getDateStringInTimeZone(utcLateEvening, 'Asia/Jakarta'), '2028-05-11');

    // 2028-05-11T01:00:00Z is 2028-05-11 08:00 WIB (Cron Trigger time)
    const cronTime = new Date('2028-05-11T01:00:00Z');
    assert.equal(getDateStringInTimeZone(cronTime, 'Asia/Jakarta'), '2028-05-11');
  });

  it('computes exact calendar day differences', () => {
    assert.equal(diffCalendarDays('2028-05-18', '2028-05-11'), 7);
    assert.equal(diffCalendarDays('2028-05-14', '2028-05-11'), 3);
    assert.equal(diffCalendarDays('2028-05-12', '2028-05-11'), 1);
    assert.equal(diffCalendarDays('2028-05-11', '2028-05-11'), 0);
    assert.equal(diffCalendarDays('2028-05-09', '2028-05-11'), -2);
    assert.equal(diffCalendarDays('', '2028-05-11'), null);
  });
});

describe('worker/reminderEngine: H-7/H-3/H-1/H-0 & weekly overdue rules', () => {
  const today = '2028-05-11';

  it('matches H-7, H-3, H-1, and Hari H when not yet notified today', () => {
    assert.equal(evaluateReminderSchedule('2028-05-18', today)?.notify, true);
    assert.equal(evaluateReminderSchedule('2028-05-18', today)?.urgency, 'h7');

    assert.equal(evaluateReminderSchedule('2028-05-14', today)?.notify, true);
    assert.equal(evaluateReminderSchedule('2028-05-14', today)?.urgency, 'h3');

    assert.equal(evaluateReminderSchedule('2028-05-12', today)?.notify, true);
    assert.equal(evaluateReminderSchedule('2028-05-12', today)?.urgency, 'h1');

    assert.equal(evaluateReminderSchedule('2028-05-11', today)?.notify, true);
    assert.equal(evaluateReminderSchedule('2028-05-11', today)?.urgency, 'h0');
  });

  it('skips non-milestone future dates (H-6, H-5, H-4, H-2, H-8)', () => {
    assert.equal(evaluateReminderSchedule('2028-05-19', today), null);
    assert.equal(evaluateReminderSchedule('2028-05-17', today), null);
    assert.equal(evaluateReminderSchedule('2028-05-13', today), null);
  });

  it('skips duplicate notification on the same day', () => {
    const decision = evaluateReminderSchedule('2028-05-11', today, '2028-05-11');
    assert.equal(decision?.notify, false);
  });

  it('enforces weekly (7-day) cadence for overdue items', () => {
    // Never notified before -> notify
    assert.equal(evaluateReminderSchedule('2028-05-08', today)?.notify, true);
    assert.equal(evaluateReminderSchedule('2028-05-08', today)?.urgency, 'overdue');

    // Notified 3 days ago -> skip
    assert.equal(evaluateReminderSchedule('2028-05-08', today, '2028-05-08')?.notify, false);
    // Notified 6 days ago -> skip
    assert.equal(evaluateReminderSchedule('2028-05-01', today, '2028-05-05')?.notify, false);
    // Notified exactly 7 days ago -> notify again
    assert.equal(evaluateReminderSchedule('2028-05-01', today, '2028-05-04')?.notify, true);
  });
});

describe('worker/reminderEngine: daily digest & deduplication', () => {
  it('combines matching items across collections, skips completed items, and deduplicates synced vendor/budget deadlines', () => {
    const now = new Date('2028-05-11T01:00:00Z'); // 2028-05-11 08:00 WIB

    const plan = buildDailyReminderPlan({
      now,
      tasks: [
        {
          id: 't1',
          docPath: 'workspaces/main/tasks/t1',
          title: 'Fitting baju akad',
          category: 'Busana',
          status: 'Proses',
          priority: 'Tinggi',
          pic: 'Pasangan',
          deadline: '2028-05-12', // H-1
          notes: 'Bawa sepatu',
        },
        {
          id: 't2',
          docPath: 'workspaces/main/tasks/t2',
          title: 'Sudah selesai',
          category: 'Umum',
          status: 'Selesai',
          priority: 'Sedang',
          pic: 'CPP',
          deadline: '2028-05-11', // Hari H, completed -> skip
          notes: '',
        },
      ],
      timelineEvents: [
        {
          id: 'tl1',
          docPath: 'workspaces/main/timelineEvents/tl1',
          phase: 'H-1 Bulan',
          title: 'Technical meeting WO',
          status: 'Belum',
          targetDate: '2028-05-18', // H-7
          pic: 'WO',
          notes: '',
        },
      ],
      budgetItems: [
        {
          id: 'b1',
          docPath: 'workspaces/main/budgetItems/b1',
          categoryId: 'tempat',
          name: 'Pelunasan Gedung',
          status: 'DP',
          budget: 18_000_000,
          realisasi: 18_000_000,
          dpLunas: 15_000_000,
          deadline: '2028-05-11', // Hari H
          notes: 'Transfer BCA',
          vendorId: 'v1',
        },
      ],
      vendors: [
        {
          id: 'v1',
          docPath: 'workspaces/main/vendors/v1',
          name: 'Gedung Serbaguna',
          categoryId: 'tempat',
          contact: '0812-3456',
          dealStatus: 'Deal',
          agreedPrice: 18_000_000,
          deposit: 15_000_000,
          paymentDeadline: '2028-05-11', // Same vendorId + deadline as b1 -> deduplicated!
          notes: '',
        },
        {
          id: 'v2',
          docPath: 'workspaces/main/vendors/v2',
          name: 'Dekorasi Taman',
          categoryId: 'tempat',
          contact: '0819-9999',
          dealStatus: 'Deal',
          agreedPrice: 12_000_000,
          deposit: 4_000_000,
          paymentDeadline: '2028-05-05', // Overdue 6 days, never notified
          notes: 'DP tahap 2',
        },
      ],
    });

    assert.equal(plan.todayWib, '2028-05-11');
    // 4 unique entries: v2 (overdue), b1+v1 merged (h0), t1 (h1), tl1 (h7)
    assert.equal(plan.entries.length, 4);
    assert.deepEqual(
      plan.entries.map((e) => e.urgency),
      ['overdue', 'h0', 'h1', 'h7']
    );
    assert.equal(plan.summary.total, 4);
    assert.equal(plan.summary.overdue, 1);
    assert.equal(plan.summary.h0, 1);
    assert.equal(plan.summary.h1, 1);
    assert.equal(plan.summary.h7, 1);

    // Both b1 and v1 docPaths are recorded for single :commit batch lastNotifiedDate update
    assert.ok(plan.docPathsToMark.includes('workspaces/main/budgetItems/b1'));
    assert.ok(plan.docPathsToMark.includes('workspaces/main/vendors/v1'));
    assert.equal(plan.docPathsToMark.length, 5);
  });
});

describe('worker/reminderEngine: cooldown, allowlist & Apps Script guard', () => {
  it('enforces 1-minute cooldown on /api/test-email', () => {
    const now = 1_700_000_060_000;
    assert.deepEqual(evaluateTestEmailCooldown(null, now), {
      allowed: true,
      retryAfterSeconds: 0,
    });
    assert.deepEqual(evaluateTestEmailCooldown(now - 60_000, now), {
      allowed: true,
      retryAfterSeconds: 0,
    });
    assert.deepEqual(evaluateTestEmailCooldown(now - 15_000, now), {
      allowed: false,
      retryAfterSeconds: 45,
    });
  });

  it('validates allowlist and email_verified', () => {
    const allowed = parseWorkerAllowedEmails('Email_Ku@Example.com, email_pasangan@example.com');
    assert.equal(isWorkerEmailAllowed('email_ku@example.com', true, allowed), true);
    assert.equal(isWorkerEmailAllowed('email_ku@example.com', false, allowed), false);
    assert.equal(isWorkerEmailAllowed('oranglain@gmail.com', true, allowed), false);
  });

  it('strictly checks Apps Script success: true response', () => {
    assert.equal(isAppsScriptSuccessResponse({ success: true }), true);
    assert.equal(isAppsScriptSuccessResponse({ success: false }), false);
    assert.equal(isAppsScriptSuccessResponse({ success: 'true' }), false);
    assert.equal(isAppsScriptSuccessResponse('<html>error</html>'), false);
    assert.equal(isAppsScriptSuccessResponse(null), false);
  });

  it('builds couple display name with safe fallback', () => {
    assert.equal(buildCoupleDisplayName({ groomName: 'Andi', brideName: 'Nadia' }), 'Andi & Nadia');
    assert.equal(buildCoupleDisplayName({}), 'WeddingPlanner');
  });

  it('builds 5 sample daily digest items relative to todayWib without technical jargon', () => {
    const sample = buildSampleDailyDigest('2026-12-28');
    assert.equal(sample.summary.total, 5);
    assert.equal(sample.summary.overdue, 1);
    assert.equal(sample.summary.h0, 1);
    assert.equal(sample.summary.h1, 1);
    assert.equal(sample.summary.h3, 1);
    assert.equal(sample.summary.h7, 1);
    assert.deepEqual(
      sample.items.map((item) => item.dueDate),
      ['2026-12-25', '2026-12-28', '2026-12-29', '2026-12-31', '2027-01-04']
    );
    for (const item of sample.items) {
      assert.equal(/cloudflare|apps script|—/i.test(`${item.title} ${item.detail}`), false);
    }
  });
});
