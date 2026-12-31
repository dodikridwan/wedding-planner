import {
  AppsScriptDigestPayload,
  RawBudgetDoc,
  RawRecipientDoc,
  RawTaskDoc,
  RawTimelineDoc,
  RawVendorDoc,
  WorkerEnv,
  WorkerExecutionContext,
  WorkerScheduledController,
  WorkspaceProfileDoc,
} from './types';
import { getServiceAccountAccessToken, verifyFirebaseIdToken } from './firebaseAuth';
import {
  commitLastNotifiedDates,
  getFirestoreDocument,
  getFirestoreRestConfig,
  listFirestoreCollection,
  updateRateLimitDocument,
} from './firestoreRest';
import {
  buildCoupleDisplayName,
  buildDailyReminderPlan,
  buildSampleDailyDigest,
  DEFAULT_TIMEZONE,
  evaluateTestEmailCooldown,
  formatJakartaTimestamp,
  getDateStringInTimeZone,
  isAppsScriptSuccessResponse,
  isWorkerEmailAllowed,
  parseWorkerAllowedEmails,
  TEST_EMAIL_COOLDOWN_MS,
} from './reminderEngine';
import { rewriteOpenGraphUrls } from './ogMeta';
import { handleAgentApiRequest } from './agentApi';

function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function asString(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function asNumber(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

async function postToAppsScript(
  appsScriptUrl: string,
  payload: AppsScriptDigestPayload
): Promise<{ ok: boolean; parsed: unknown; rawText: string; status: number }> {
  // Google Apps Script Web App often returns HTTP 302 redirecting to script.googleusercontent.com.
  // `redirect: 'follow'` ensures the Worker follows the redirect and receives the final JSON body.
  const res = await fetch(appsScriptUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });

  const rawText = await res.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = null;
  }
  return {
    ok: res.ok && isAppsScriptSuccessResponse(parsed),
    parsed,
    rawText,
    status: res.status,
  };
}

async function fetchActiveRecipients(
  env: WorkerEnv,
  accessToken: string
): Promise<{ profile: WorkspaceProfileDoc; recipients: RawRecipientDoc[] }> {
  const config = getFirestoreRestConfig(env);
  const wsPath = `workspaces/${config.workspaceId}`;
  const [profileDoc, recipientDocs] = await Promise.all([
    getFirestoreDocument(config, accessToken, wsPath),
    listFirestoreCollection(config, accessToken, `${wsPath}/notificationRecipients`),
  ]);

  const profile: WorkspaceProfileDoc = {
    groomName: asString(profileDoc?.data.groomName),
    brideName: asString(profileDoc?.data.brideName),
    weddingDate: asString(profileDoc?.data.weddingDate),
  };

  const recipients: RawRecipientDoc[] = recipientDocs
    .map((d) => ({
      id: d.id,
      docPath: d.docPath,
      email: asString(d.data.email).toLowerCase(),
      label: asString(d.data.label),
      role: asString(d.data.role) || 'Tambahan',
      active: d.data.active !== false,
    }))
    .filter((r) => r.active && r.email.includes('@'));

  return { profile, recipients };
}

async function handleTestEmailRequest(request: Request, env: WorkerEnv): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse(
      { success: false, error: 'Metode tidak diizinkan. Gunakan POST.' },
      405,
      { Allow: 'POST' }
    );
  }

  const projectId = (env.FIREBASE_PROJECT_ID ?? '').trim();
  const appsScriptUrl = (env.APPS_SCRIPT_URL ?? '').trim();
  const appsScriptToken = (env.APPS_SCRIPT_SECRET_TOKEN ?? '').trim();

  if (!projectId || !env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    return jsonResponse(
      {
        success: false,
        error:
          'Konfigurasi Firebase Service Account belum lengkap di Cloudflare Secrets. Ikuti panduan deploy terlebih dahulu.',
      },
      503
    );
  }

  if (!appsScriptUrl || !appsScriptToken) {
    return jsonResponse(
      {
        success: false,
        error:
          'APPS_SCRIPT_URL atau APPS_SCRIPT_SECRET_TOKEN belum disetel di Cloudflare Secrets.',
      },
      503
    );
  }

  const authHeader = request.headers.get('Authorization') ?? '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!bearerMatch) {
    return jsonResponse(
      { success: false, error: 'Token autentikasi tidak ditemukan. Silakan masuk ulang.' },
      401
    );
  }

  let verifiedUser: { uid: string; email: string; emailVerified: boolean };
  try {
    verifiedUser = await verifyFirebaseIdToken(bearerMatch[1].trim(), projectId);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Token tidak valid.';
    return jsonResponse({ success: false, error: message }, 401);
  }

  const allowedEmails = parseWorkerAllowedEmails(env.ALLOWED_EMAILS);
  if (!isWorkerEmailAllowed(verifiedUser.email, verifiedUser.emailVerified, allowedEmails)) {
    return jsonResponse(
      {
        success: false,
        error: 'Akses ditolak. Hanya dua akun Google pasangan terdaftar yang dapat mengirim email tes.',
      },
      403
    );
  }

  try {
    const config = getFirestoreRestConfig(env);
    const accessToken = await getServiceAccountAccessToken(env);
    const rateLimitPath = `workspaces/${config.workspaceId}/notificationMeta/rateLimit`;
    const rateLimitDoc = await getFirestoreDocument(config, accessToken, rateLimitPath);

    const lastTestRaw = asString(rateLimitDoc?.data.lastTestEmailAt);
    const lastTestMs = lastTestRaw ? Date.parse(lastTestRaw) : null;
    const now = new Date();
    const cooldown = evaluateTestEmailCooldown(
      lastTestMs !== null && Number.isFinite(lastTestMs) ? lastTestMs : null,
      now.getTime(),
      TEST_EMAIL_COOLDOWN_MS
    );

    if (!cooldown.allowed) {
      return jsonResponse(
        {
          success: false,
          error: `Mohon tunggu ${cooldown.retryAfterSeconds} detik sebelum mengirim email tes lagi.`,
          retryAfterSeconds: cooldown.retryAfterSeconds,
        },
        429,
        { 'Retry-After': String(cooldown.retryAfterSeconds) }
      );
    }

    const { profile, recipients } = await fetchActiveRecipients(env, accessToken);
    if (recipients.length === 0) {
      return jsonResponse(
        {
          success: false,
          error: 'Belum ada email penerima aktif di Firestore. Tambahkan minimal 1 email terlebih dahulu.',
        },
        400
      );
    }

    const bodyJson = (await request.json().catch(() => ({}))) as { kind?: unknown };
    const isSampleDigest = bodyJson?.kind === 'sample-digest';

    const timeZone = (env.REMINDER_TIMEZONE ?? '').trim() || DEFAULT_TIMEZONE;
    const todayWib = getDateStringInTimeZone(now, timeZone);

    const hasProfileCouple = Boolean((profile.groomName ?? '').trim() || (profile.brideName ?? '').trim());
    const sampleDigest = isSampleDigest ? buildSampleDailyDigest(todayWib) : null;

    const payload: AppsScriptDigestPayload = isSampleDigest && sampleDigest
      ? {
          secretToken: appsScriptToken,
          mode: 'daily-digest',
          todayWib,
          generatedAtWib: formatJakartaTimestamp(now, timeZone),
          coupleName: hasProfileCouple ? buildCoupleDisplayName(profile) : 'ANDI & NADIA (Contoh)',
          weddingDate: (profile.weddingDate ?? '').trim() || '2028-12-24',
          recipients: recipients.map((r) => r.email),
          requestedBy: verifiedUser.email,
          summary: sampleDigest.summary,
          items: sampleDigest.items,
        }
      : {
          secretToken: appsScriptToken,
          mode: 'test',
          todayWib,
          generatedAtWib: formatJakartaTimestamp(now, timeZone),
          coupleName: buildCoupleDisplayName(profile),
          weddingDate: profile.weddingDate ?? '',
          recipients: recipients.map((r) => r.email),
          requestedBy: verifiedUser.email,
          summary: { total: 1, overdue: 0, h0: 0, h1: 1, h3: 0, h7: 0 },
          items: [
            {
              sourceType: 'tugas',
              categoryLabel: 'Email Uji Coba',
              title: 'Tes koneksi pengingat otomatis WeddingPlanner berhasil',
              dueDate: todayWib,
              diffDays: 0,
              urgency: 'h0',
              urgencyLabel: 'Tes Koneksi',
              statusLabel: 'Aktif',
              detail: `Dikirim oleh ${verifiedUser.email} ke ${recipients.length} penerima aktif.`,
            },
          ],
        };

    const scriptResult = await postToAppsScript(appsScriptUrl, payload);
    if (!scriptResult.ok) {
      const scriptErr =
        typeof scriptResult.parsed === 'object' &&
        scriptResult.parsed !== null &&
        typeof (scriptResult.parsed as { error?: unknown }).error === 'string'
          ? (scriptResult.parsed as { error: string }).error
          : `Layanan pengiriman email menolak permintaan (HTTP ${scriptResult.status}).`;
      return jsonResponse({ success: false, error: scriptErr }, 502);
    }

    await updateRateLimitDocument(config, accessToken, now.toISOString(), verifiedUser.email);

    return jsonResponse({
      success: true,
      recipientCount: recipients.length,
      message: isSampleDigest
        ? `Contoh email pengingat harian berhasil dikirim ke ${recipients.length} alamat penerima aktif.`
        : `Email tes berhasil dikirim ke ${recipients.length} alamat penerima aktif.`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada layanan pengiriman email.';
    return jsonResponse({ success: false, error: message }, 500);
  }
}

export async function runScheduledReminderJob(env: WorkerEnv, now: Date): Promise<void> {
  const appsScriptUrl = (env.APPS_SCRIPT_URL ?? '').trim();
  const appsScriptToken = (env.APPS_SCRIPT_SECRET_TOKEN ?? '').trim();
  if (!appsScriptUrl || !appsScriptToken) {
    console.warn('[cron] APPS_SCRIPT_URL atau APPS_SCRIPT_SECRET_TOKEN belum disetel; melewati siklus.');
    return;
  }

  const config = getFirestoreRestConfig(env);
  const accessToken = await getServiceAccountAccessToken(env);
  const wsPath = `workspaces/${config.workspaceId}`;

  const [profileDoc, taskDocs, timelineDocs, budgetDocs, vendorDocs, recipientDocs] =
    await Promise.all([
      getFirestoreDocument(config, accessToken, wsPath),
      listFirestoreCollection(config, accessToken, `${wsPath}/tasks`),
      listFirestoreCollection(config, accessToken, `${wsPath}/timelineEvents`),
      listFirestoreCollection(config, accessToken, `${wsPath}/budgetItems`),
      listFirestoreCollection(config, accessToken, `${wsPath}/vendors`),
      listFirestoreCollection(config, accessToken, `${wsPath}/notificationRecipients`),
    ]);

  const activeRecipients = recipientDocs
    .map((d) => ({
      email: asString(d.data.email).toLowerCase(),
      active: d.data.active !== false,
    }))
    .filter((r) => r.active && r.email.includes('@'))
    .map((r) => r.email);

  if (activeRecipients.length === 0) {
    console.log('[cron] Tidak ada email penerima aktif di Firestore; tidak mengirim email.');
    return;
  }

  const tasks: RawTaskDoc[] = taskDocs.map((d) => ({
    id: d.id,
    docPath: d.docPath,
    title: asString(d.data.title),
    category: asString(d.data.category),
    status: d.data.completed === true ? 'Selesai' : asString(d.data.status) || 'Belum',
    priority: asString(d.data.priority),
    pic: asString(d.data.pic),
    deadline: asString(d.data.dueDate) || asString(d.data.deadline),
    notes: asString(d.data.notes),
    lastNotifiedDate: asString(d.data.lastNotifiedDate),
  }));

  const timelineEvents: RawTimelineDoc[] = timelineDocs.map((d) => ({
    id: d.id,
    docPath: d.docPath,
    phase: asString(d.data.phase),
    title: asString(d.data.title),
    status: d.data.completed === true ? 'Selesai' : asString(d.data.status) || 'Belum',
    targetDate: asString(d.data.date) || asString(d.data.targetDate),
    pic: asString(d.data.pic),
    notes: asString(d.data.notes),
    lastNotifiedDate: asString(d.data.lastNotifiedDate),
  }));

  const budgetItems: RawBudgetDoc[] = budgetDocs.map((d) => ({
    id: d.id,
    docPath: d.docPath,
    categoryId: asString(d.data.categoryId),
    name: asString(d.data.name),
    status: asString(d.data.status),
    budget: asNumber(d.data.budget),
    realisasi: asNumber(d.data.realisasi),
    dpLunas: asNumber(d.data.dpLunas),
    deadline: asString(d.data.deadline),
    notes: asString(d.data.notes),
    vendorId: asString(d.data.vendorId) || undefined,
    lastNotifiedDate: asString(d.data.lastNotifiedDate),
  }));

  const vendors: RawVendorDoc[] = vendorDocs.map((d) => ({
    id: d.id,
    docPath: d.docPath,
    name: asString(d.data.name),
    categoryId: asString(d.data.categoryId),
    contact: asString(d.data.contact),
    dealStatus: asString(d.data.dealStatus),
    agreedPrice: asNumber(d.data.agreedPrice),
    deposit: asNumber(d.data.deposit),
    paymentDeadline: asString(d.data.paymentDeadline),
    notes: asString(d.data.notes),
    lastNotifiedDate: asString(d.data.lastNotifiedDate),
  }));

  const timeZone = (env.REMINDER_TIMEZONE ?? '').trim() || DEFAULT_TIMEZONE;
  const plan = buildDailyReminderPlan({
    now,
    timeZone,
    tasks,
    timelineEvents,
    budgetItems,
    vendors,
  });

  if (plan.entries.length === 0) {
    console.log(`[cron] ${plan.todayWib}: Tidak ada jadwal atau jatuh tempo yang perlu diingatkan hari ini.`);
    return;
  }

  const profile: WorkspaceProfileDoc = {
    groomName: asString(profileDoc?.data.groomName),
    brideName: asString(profileDoc?.data.brideName),
    weddingDate: asString(profileDoc?.data.weddingDate),
  };

  const payload: AppsScriptDigestPayload = {
    secretToken: appsScriptToken,
    mode: 'daily-digest',
    todayWib: plan.todayWib,
    generatedAtWib: formatJakartaTimestamp(now, timeZone),
    coupleName: buildCoupleDisplayName(profile),
    weddingDate: profile.weddingDate ?? '',
    recipients: activeRecipients,
    summary: plan.summary,
    items: plan.entries.map((entry) => ({
      sourceType: entry.sourceType,
      categoryLabel: entry.categoryLabel,
      title: entry.title,
      dueDate: entry.dueDate,
      diffDays: entry.diffDays,
      urgency: entry.urgency,
      urgencyLabel: entry.urgencyLabel,
      statusLabel: entry.statusLabel,
      detail: entry.detail,
      amountRemaining: entry.amountRemaining,
    })),
  };

  const scriptResult = await postToAppsScript(appsScriptUrl, payload);
  if (!scriptResult.ok) {
    // CRITICAL: Do NOT update lastNotifiedDate when Apps Script fails or returns success !== true!
    console.error(
      `[cron] Pengiriman email via Apps Script gagal (HTTP ${scriptResult.status}). lastNotifiedDate tidak diperbarui.`,
      scriptResult.rawText.slice(0, 300)
    );
    return;
  }

  await commitLastNotifiedDates(config, accessToken, plan.docPathsToMark, plan.todayWib);
  console.log(
    `[cron] ${plan.todayWib}: Mengirim 1 email ringkasan (${plan.entries.length} item) ke ${activeRecipients.length} penerima dan memperbarui ${plan.docPathsToMark.length} dokumen.`
  );
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/test-email') {
      return handleTestEmailRequest(request, env);
    }
    if (url.pathname === '/api/agent' || url.pathname.startsWith('/api/agent/')) {
      return handleAgentApiRequest(request, env, url);
    }
    if (url.pathname === '/' && (request.method === 'GET' || request.method === 'HEAD')) {
      const assetResponse = await env.ASSETS.fetch(request);
      const contentType = assetResponse.headers.get('content-type') || '';
      if (!assetResponse.ok || !contentType.includes('text/html')) {
        return assetResponse;
      }
      const headers = new Headers(assetResponse.headers);
      headers.delete('content-length');
      headers.delete('etag');
      if (request.method === 'HEAD') {
        return new Response(null, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers,
        });
      }
      const html = await assetResponse.text();
      return new Response(rewriteOpenGraphUrls(html, url.origin), {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers,
      });
    }
    return env.ASSETS.fetch(request);
  },

  async scheduled(
    controller: WorkerScheduledController,
    env: WorkerEnv,
    ctx: WorkerExecutionContext
  ): Promise<void> {
    const runAt = new Date(controller.scheduledTime || Date.now());
    ctx.waitUntil(runScheduledReminderJob(env, runAt));
  },
};
