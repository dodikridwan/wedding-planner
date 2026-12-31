import { WorkerEnv } from './types';
import { getServiceAccountAccessToken } from './firebaseAuth';
import {
  createFirestoreDocument,
  DecodedFirestoreDoc,
  getFirestoreDocument,
  getFirestoreRestConfig,
  listFirestoreCollection,
  upsertFirestoreDocument,
} from './firestoreRest';

/**
 * Endpoint API untuk AI agent (misalnya bot WhatsApp/Telegram atau asisten AI pribadi).
 *
 * Keamanan:
 * - Autentikasi 1 token rahasia `AGENT_API_TOKEN` (Cloudflare Secret),
 *   dikirim sebagai `Authorization: Bearer <token>` dan dibandingkan
 *   secara constant-time (hash SHA-256 kedua sisi, lalu XOR semua byte).
 * - Agent tidak login memakai akun Google pemilik dan bukan administrator.
 * - Hanya koleksi planner yang diizinkan yang bisa dibaca/diubah.
 *   `notificationRecipients`, reset data, tema, dan backup tidak disentuh.
 * - Tidak ada operasi hapus permanen; vendor batal diubah statusnya menjadi 'Batal'.
 */

export const AGENT_READABLE_COLLECTIONS = [
  'tasks',
  'timelineEvents',
  'vendors',
  'budgetItems',
  'guests',
  'seserahanItems',
  'maharItems',
  'kuaRequirements',
  'kuaWorkflowSteps',
  'plannerOptions',
] as const;

export type AgentReadableCollection = (typeof AGENT_READABLE_COLLECTIONS)[number];

export function isAgentReadableCollection(name: string): name is AgentReadableCollection {
  return (AGENT_READABLE_COLLECTIONS as readonly string[]).includes(name);
}

const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 500;

export function parseAgentLimit(raw: string | null): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_LIMIT;
  return Math.min(Math.floor(n), MAX_LIMIT);
}

/** Perbandingan constant-time: hash kedua nilai, lalu XOR seluruh byte. */
export async function constantTimeTokenEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const va = new Uint8Array(ha);
  const vb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < va.length; i += 1) {
    diff |= va[i] ^ vb[i];
  }
  return diff === 0;
}

// Rate limit best-effort per isolate Worker. Ini pengaman tambahan;
// perlindungan utama tetap token rahasia. Untuk batas yang persisten,
// tambahkan Rate Limiting Rule di dashboard Cloudflare untuk /api/agent/*.
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 60;
const rateLimitHits = new Map<string, number[]>();

export function checkAgentRateLimit(key: string, nowMs: number): boolean {
  const hits = (rateLimitHits.get(key) ?? []).filter((t) => nowMs - t < RATE_LIMIT_WINDOW_MS);
  if (hits.length >= RATE_LIMIT_MAX) {
    rateLimitHits.set(key, hits);
    return false;
  }
  hits.push(nowMs);
  rateLimitHits.set(key, hits);
  return true;
}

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
  return typeof val === 'string' ? val : '';
}

function asNumber(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export interface AgentSummaryInput {
  profile: Record<string, unknown> | null;
  collections: Partial<Record<AgentReadableCollection, DecodedFirestoreDoc[]>>;
}

export function buildAgentSummary(input: AgentSummaryInput): Record<string, unknown> {
  const counts: Record<string, number> = {};
  for (const name of AGENT_READABLE_COLLECTIONS) {
    counts[name] = input.collections[name]?.length ?? 0;
  }

  const vendors = input.collections.vendors ?? [];
  const unpaidVendors = vendors
    .filter((v) => asString(v.data.dealStatus) === 'Deal')
    .map((v) => ({
      id: v.id,
      name: asString(v.data.name),
      agreedPrice: asNumber(v.data.agreedPrice),
      deposit: asNumber(v.data.deposit),
      remaining: Math.max(0, asNumber(v.data.agreedPrice) - asNumber(v.data.deposit)),
      paymentDeadline: asString(v.data.paymentDeadline),
    }))
    .filter((v) => v.remaining > 0)
    .sort((a, b) => (a.paymentDeadline || '9999').localeCompare(b.paymentDeadline || '9999'));

  const budgetItems = input.collections.budgetItems ?? [];
  const budgetTotals = {
    budget: budgetItems.reduce((s, b) => s + asNumber(b.data.budget), 0),
    realisasi: budgetItems.reduce((s, b) => s + asNumber(b.data.realisasi), 0),
    dpLunas: budgetItems.reduce((s, b) => s + asNumber(b.data.dpLunas), 0),
  };

  const openTasks = (input.collections.tasks ?? [])
    .filter((t) => t.data.completed !== true)
    .map((t) => ({
      id: t.id,
      title: asString(t.data.title),
      dueDate: asString(t.data.dueDate),
      priority: asString(t.data.priority),
      pic: asString(t.data.pic),
    }))
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));

  const upcomingTimeline = (input.collections.timelineEvents ?? [])
    .filter((e) => e.data.completed !== true)
    .map((e) => ({
      id: e.id,
      title: asString(e.data.title),
      phase: asString(e.data.phase),
      date: asString(e.data.date),
      pic: asString(e.data.pic),
    }))
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));

  const p = input.profile ?? {};
  return {
    profile: {
      groomName: asString(p.groomName),
      brideName: asString(p.brideName),
      weddingDate: asString(p.weddingDate),
      weddingBudget: asNumber(p.weddingBudget),
      seserahanBudget: asNumber(p.seserahanBudget),
    },
    counts,
    budgetTotals,
    unpaidVendors,
    openTasks,
    upcomingTimeline,
  };
}

async function authorizeAgentRequest(request: Request, env: WorkerEnv): Promise<Response | null> {
  const expected = (env.AGENT_API_TOKEN ?? '').trim();
  if (!expected) {
    return jsonResponse(
      { success: false, error: 'AGENT_API_TOKEN belum disetel di Cloudflare Secrets.' },
      503
    );
  }
  const authHeader = request.headers.get('Authorization') ?? '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return jsonResponse({ success: false, error: 'Token agent tidak ditemukan.' }, 401);
  }
  const ok = await constantTimeTokenEqual(match[1].trim(), expected);
  if (!ok) {
    return jsonResponse({ success: false, error: 'Token agent tidak valid.' }, 401);
  }
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (!checkAgentRateLimit(ip, Date.now())) {
    return jsonResponse(
      { success: false, error: 'Terlalu banyak permintaan. Coba lagi sebentar.' },
      429,
      { 'Retry-After': '60' }
    );
  }
  return null;
}

/**
 * Rute:
 *   GET  /api/agent/summary
 *   GET  /api/agent/collections/:name?limit=200
 *   GET  /api/agent/collections/:name/:id
 *   POST  /api/agent/collections/:name       (tambah, semua koleksi planner)
 *   PATCH /api/agent/collections/:name/:id   (ubah, semua koleksi planner)
 *
 * POST wajib membawa header `Idempotency-Key`. ID dokumen diturunkan
 * secara deterministik dari kunci itu dan catatan anti-dobel disimpan
 * terpisah di `agentMeta`, bukan sebagai field di dokumen planner,
 * agar tidak melanggar `hasOnly` di firestore.rules.
 */
export async function handleAgentApiRequest(
  request: Request,
  env: WorkerEnv,
  url: URL
): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST' && request.method !== 'PATCH') {
    return jsonResponse(
      { success: false, error: 'Metode tidak diizinkan. Gunakan GET, POST, atau PATCH.' },
      405,
      { Allow: 'GET, POST, PATCH' }
    );
  }

  const authError = await authorizeAgentRequest(request, env);
  if (authError) return authError;

  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    return jsonResponse(
      { success: false, error: 'Konfigurasi Firebase Service Account belum lengkap.' },
      503
    );
  }

  const segments = url.pathname.split('/').filter(Boolean); // ['api','agent',...]
  const config = getFirestoreRestConfig(env);
  const wsPath = `workspaces/${config.workspaceId}`;

  try {
    const accessToken = await getServiceAccountAccessToken(env);

    if (request.method === 'POST') {
      return handleAgentCreate(request, env, url, segments, accessToken);
    }
    if (request.method === 'PATCH') {
      return handleAgentPatch(request, env, segments, accessToken);
    }

    if (segments.length === 3 && segments[2] === 'summary') {
      const [profileDoc, ...collectionDocs] = await Promise.all([
        getFirestoreDocument(config, accessToken, wsPath),
        ...AGENT_READABLE_COLLECTIONS.map((name) =>
          listFirestoreCollection(config, accessToken, `${wsPath}/${name}`)
        ),
      ]);
      const collections: Partial<Record<AgentReadableCollection, DecodedFirestoreDoc[]>> = {};
      AGENT_READABLE_COLLECTIONS.forEach((name, i) => {
        collections[name] = collectionDocs[i];
      });
      return jsonResponse({
        success: true,
        data: buildAgentSummary({ profile: profileDoc?.data ?? null, collections }),
      });
    }

    if (segments.length >= 4 && segments[2] === 'collections') {
      const name = decodeURIComponent(segments[3]);
      if (!isAgentReadableCollection(name)) {
        return jsonResponse(
          { success: false, error: `Koleksi "${name}" tidak diizinkan untuk agent.` },
          403
        );
      }
      if (segments.length === 5) {
        const id = decodeURIComponent(segments[4]);
        if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
          return jsonResponse({ success: false, error: 'ID dokumen tidak valid.' }, 400);
        }
        const doc = await getFirestoreDocument(config, accessToken, `${wsPath}/${name}/${id}`);
        if (!doc) {
          return jsonResponse({ success: false, error: 'Dokumen tidak ditemukan.' }, 404);
        }
        return jsonResponse({ success: true, data: { id: doc.id, ...doc.data } });
      }
      if (segments.length === 4) {
        const limit = parseAgentLimit(url.searchParams.get('limit'));
        const docs = await listFirestoreCollection(config, accessToken, `${wsPath}/${name}`);
        const page = docs.slice(0, limit);
        return jsonResponse({
          success: true,
          data: page.map((d) => ({ id: d.id, ...d.data })),
          total: docs.length,
          truncated: docs.length > page.length,
        });
      }
    }

    return jsonResponse({ success: false, error: 'Rute agent tidak ditemukan.' }, 404);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada endpoint agent.';
    return jsonResponse({ success: false, error: message }, 500);
  }
}

// ---------------------------------------------------------------------------
// Tahap 2: tambah data (tasks, timelineEvents, vendors)
// ---------------------------------------------------------------------------

export const AGENT_CREATABLE_COLLECTIONS = [
  'tasks',
  'timelineEvents',
  'vendors',
  'budgetItems',
  'guests',
  'seserahanItems',
  'maharItems',
  'kuaRequirements',
  'kuaWorkflowSteps',
] as const;
export type AgentCreatableCollection = (typeof AGENT_CREATABLE_COLLECTIONS)[number];

export function isAgentCreatableCollection(name: string): name is AgentCreatableCollection {
  return (AGENT_CREATABLE_COLLECTIONS as readonly string[]).includes(name);
}

const MAX_BODY_BYTES = 16_384;
const MAX_MONEY = 100_000_000_000;

interface FieldSpec {
  kind: 'string' | 'number' | 'int' | 'boolean' | 'date' | 'enum';
  min?: number;
  max?: number;
  maxLen?: number;
  minLen?: number;
  values?: readonly string[];
  required?: boolean;
  default?: string | number | boolean;
}

const CREATE_FIELD_SPECS: Record<AgentCreatableCollection, Record<string, FieldSpec>> = {
  tasks: {
    title: { kind: 'string', minLen: 1, maxLen: 200, required: true },
    category: { kind: 'string', minLen: 1, maxLen: 60, default: 'Umum' },
    priority: { kind: 'enum', values: ['Tinggi', 'Sedang', 'Rendah'], default: 'Sedang' },
    dueDate: { kind: 'date', default: '' },
    pic: { kind: 'enum', values: ['Bersama', 'CPW', 'CPP'], default: 'Bersama' },
    completed: { kind: 'boolean', default: false },
    notes: { kind: 'string', maxLen: 400, default: '' },
  },
  timelineEvents: {
    title: { kind: 'string', minLen: 1, maxLen: 200, required: true },
    phase: { kind: 'string', minLen: 1, maxLen: 80, required: true },
    date: { kind: 'date', default: '' },
    pic: { kind: 'enum', values: ['Bersama', 'CPW', 'CPP'], default: 'Bersama' },
    completed: { kind: 'boolean', default: false },
    notes: { kind: 'string', maxLen: 400, default: '' },
  },
  vendors: {
    name: { kind: 'string', minLen: 1, maxLen: 160, required: true },
    categoryId: { kind: 'string', minLen: 1, maxLen: 60, required: true },
    contact: { kind: 'string', maxLen: 120, default: '' },
    packageDesc: { kind: 'string', maxLen: 500, default: '' },
    estimatedPrice: { kind: 'number', default: 0 },
    agreedPrice: { kind: 'number', default: 0 },
    deposit: { kind: 'number', default: 0 },
    paymentDeadline: { kind: 'date', default: '' },
    dealStatus: {
      kind: 'enum',
      values: ['Survei', 'Shortlist', 'Deal', 'Batal'],
      default: 'Survei',
    },
    notes: { kind: 'string', maxLen: 500, default: '' },
  },
  budgetItems: {
    categoryId: { kind: 'string', minLen: 1, maxLen: 60, required: true },
    name: { kind: 'string', minLen: 1, maxLen: 160, required: true },
    status: { kind: 'enum', values: ['Belum', 'On Progress', 'Done'], default: 'Belum' },
    budget: { kind: 'number', default: 0 },
    realisasi: { kind: 'number', default: 0 },
    dpLunas: { kind: 'number', default: 0 },
    deadline: { kind: 'date', default: '' },
    notes: { kind: 'string', maxLen: 500, default: '' },
    vendorId: { kind: 'string', maxLen: 128 },
  },
  guests: {
    nama: { kind: 'string', minLen: 1, maxLen: 160, required: true },
    tamuDari: { kind: 'enum', values: ['CPW', 'CPP'], required: true },
    hubungan: { kind: 'string', minLen: 1, maxLen: 60, required: true },
    jenisUndangan: { kind: 'enum', values: ['Cetak', 'Digital'], default: 'Digital' },
    jumlahTamu: { kind: 'int', min: 1, max: 50, default: 1 },
    status: { kind: 'enum', values: ['Belum', 'Terkirim'], default: 'Belum' },
    rsvpStatus: { kind: 'enum', values: ['Menunggu', 'Hadir', 'Berhalangan'], default: 'Menunggu' },
    keterangan: { kind: 'string', maxLen: 300, default: '' },
  },
  seserahanItems: {
    categoryId: { kind: 'string', minLen: 1, maxLen: 60, required: true },
    barang: { kind: 'string', minLen: 1, maxLen: 160, required: true },
    brand: { kind: 'string', maxLen: 120, default: '' },
    anggaran: { kind: 'number', default: 0 },
    realisasi: { kind: 'number', default: 0 },
    status: { kind: 'enum', values: ['Belum', 'On Progress', 'Done'], default: 'Belum' },
    keterangan: { kind: 'string', maxLen: 500, default: '' },
  },
  maharItems: {
    namaBarang: { kind: 'string', minLen: 1, maxLen: 160, required: true },
    spesifikasi: { kind: 'string', maxLen: 240, default: '' },
    anggaran: { kind: 'number', default: 0 },
    realisasi: { kind: 'number', default: 0 },
    status: { kind: 'enum', values: ['Belum', 'On Progress', 'Done'], default: 'Belum' },
    keterangan: { kind: 'string', maxLen: 400, default: '' },
  },
  kuaRequirements: {
    side: { kind: 'enum', values: ['CPW', 'CPP'], required: true },
    order: { kind: 'int', min: 1, max: 100, required: true },
    label: { kind: 'string', minLen: 1, maxLen: 200, required: true },
    price: { kind: 'number', default: 0 },
    done: { kind: 'boolean', default: false },
  },
  kuaWorkflowSteps: {
    side: { kind: 'enum', values: ['CPW', 'CPP'], required: true },
    stepNumber: { kind: 'int', min: 1, max: 100, required: true },
    title: { kind: 'string', minLen: 1, maxLen: 240, required: true },
    note: { kind: 'string', maxLen: 300, default: '' },
    done: { kind: 'boolean', default: false },
  },
};

function isValidCalendarDate(val: string): boolean {
  if (val === '') return true;
  const m = val.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return (
    d.getUTCFullYear() === Number(m[1]) &&
    d.getUTCMonth() === Number(m[2]) - 1 &&
    d.getUTCDate() === Number(m[3])
  );
}

export type AgentCreateValidation =
  | { ok: true; data: Record<string, string | number | boolean> }
  | { ok: false; errors: string[] };

/** Validasi ketat sesuai firestore.rules. Field di luar skema ditolak. */
export function validateAgentCreate(
  collection: AgentCreatableCollection,
  body: unknown
): AgentCreateValidation {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, errors: ['Body harus berupa objek JSON.'] };
  }
  const input = body as Record<string, unknown>;
  const specs = CREATE_FIELD_SPECS[collection];
  const errors: string[] = [];
  const data: Record<string, string | number | boolean> = {};

  for (const key of Object.keys(input)) {
    if (!(key in specs)) {
      errors.push(`Field "${key}" tidak dikenal untuk ${collection}.`);
    }
  }

  for (const [key, spec] of Object.entries(specs)) {
    const raw = input[key];
    if (raw === undefined || raw === null) {
      if (spec.required) {
        errors.push(`Field "${key}" wajib diisi.`);
      } else if (spec.default !== undefined) {
        data[key] = spec.default;
      }
      continue;
    }
    if (spec.kind === 'string' || spec.kind === 'enum' || spec.kind === 'date') {
      if (typeof raw !== 'string') {
        errors.push(`Field "${key}" harus berupa teks.`);
        continue;
      }
      const val = raw.trim();
      if (spec.minLen && val.length < spec.minLen) {
        errors.push(`Field "${key}" tidak boleh kosong.`);
        continue;
      }
      if (spec.maxLen && val.length > spec.maxLen) {
        errors.push(`Field "${key}" maksimal ${spec.maxLen} karakter.`);
        continue;
      }
      if (spec.kind === 'enum' && spec.values && !spec.values.includes(val)) {
        errors.push(`Field "${key}" harus salah satu dari: ${spec.values.join(', ')}.`);
        continue;
      }
      if (spec.kind === 'date' && !isValidCalendarDate(val)) {
        errors.push(`Field "${key}" harus tanggal YYYY-MM-DD yang valid atau kosong.`);
        continue;
      }
      data[key] = val;
    } else if (spec.kind === 'int') {
      const min = spec.min ?? 0;
      const max = spec.max ?? MAX_MONEY;
      if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < min || raw > max) {
        errors.push(`Field "${key}" harus bilangan bulat ${min} sampai ${max}.`);
        continue;
      }
      data[key] = raw;
    } else if (spec.kind === 'number') {
      if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw > MAX_MONEY) {
        errors.push(`Field "${key}" harus angka 0 sampai ${MAX_MONEY}.`);
        continue;
      }
      data[key] = raw;
    } else if (spec.kind === 'boolean') {
      if (typeof raw !== 'boolean') {
        errors.push(`Field "${key}" harus true atau false.`);
        continue;
      }
      data[key] = raw;
    }
  }

  if (
    typeof data.categoryId === 'string' &&
    !/^[a-zA-Z0-9_-]+$/.test(data.categoryId)
  ) {
    errors.push('Field "categoryId" hanya boleh huruf, angka, garis bawah, dan tanda hubung.');
  }

  return errors.length > 0 ? { ok: false, errors } : { ok: true, data };
}

/**
 * Mapping sinkronisasi vendor ke budgetItems, sama persis dengan
 * syncVendorToBudget di aplikasi web. Mengembalikan null bila vendor
 * belum perlu masuk anggaran.
 */
export function buildVendorBudgetSync(
  vendor: Record<string, string | number | boolean>,
  vendorId: string
): Record<string, string | number | boolean> | null {
  if (vendor.dealStatus !== 'Deal') return null;
  const agreedPrice = asNumber(vendor.agreedPrice);
  const deposit = asNumber(vendor.deposit);
  const status =
    deposit >= agreedPrice && agreedPrice > 0 ? 'Done' : 'On Progress';
  return {
    categoryId: asString(vendor.categoryId),
    name: asString(vendor.name),
    status,
    budget: asNumber(vendor.estimatedPrice),
    realisasi: agreedPrice,
    dpLunas: deposit,
    deadline: asString(vendor.paymentDeadline),
    notes: asString(vendor.packageDesc) || asString(vendor.notes),
    vendorId,
  };
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const ID_PREFIX: Record<AgentCreatableCollection, string> = {
  tasks: 'tk',
  timelineEvents: 'tl',
  vendors: 'vn',
  budgetItems: 'bg',
  guests: 'gt',
  seserahanItems: 'ss',
  maharItems: 'mh',
  kuaRequirements: 'kq',
  kuaWorkflowSteps: 'kw',
};

async function handleAgentCreate(
  request: Request,
  env: WorkerEnv,
  url: URL,
  segments: string[],
  accessToken: string
): Promise<Response> {
  if (segments.length !== 4 || segments[2] !== 'collections') {
    return jsonResponse({ success: false, error: 'Rute agent tidak ditemukan.' }, 404);
  }
  const name = decodeURIComponent(segments[3]);
  if (!isAgentCreatableCollection(name)) {
    return jsonResponse(
      {
        success: false,
        error: `Koleksi "${name}" tidak bisa ditambah agent.`,
      },
      403
    );
  }

  const idempotencyKey = (request.headers.get('Idempotency-Key') ?? '').trim();
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(idempotencyKey)) {
    return jsonResponse(
      {
        success: false,
        error: 'Header Idempotency-Key wajib ada (8-128 karakter huruf/angka/-/_).',
      },
      400
    );
  }

  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY_BYTES) {
    return jsonResponse({ success: false, error: 'Body terlalu besar.' }, 413);
  }
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ success: false, error: 'Body harus JSON yang valid.' }, 400);
  }

  const validation = validateAgentCreate(name, body);
  if (!validation.ok) {
    return jsonResponse(
      { success: false, error: 'Data tidak valid.', details: 'errors' in validation ? validation.errors : [] },
      422
    );
  }
  const fields = 'data' in validation ? validation.data : {};

  const config = getFirestoreRestConfig(env);
  const wsPath = `workspaces/${config.workspaceId}`;

  const optionError = await validateAgainstOptions(name, fields, accessToken, env);
  if (optionError) return optionError;

  const keyHash = await sha256Hex(`${name}:${idempotencyKey}`);
  const docId = `${ID_PREFIX[name]}-${keyHash.slice(0, 20)}`;
  const payloadHash = await sha256Hex(JSON.stringify(fields));
  const metaPath = `${wsPath}/agentMeta/${keyHash.slice(0, 32)}`;

  const existingMeta = await getFirestoreDocument(config, accessToken, metaPath);
  if (existingMeta) {
    if (asString(existingMeta.data.payloadHash) !== payloadHash) {
      return jsonResponse(
        {
          success: false,
          error: 'Idempotency-Key sudah dipakai untuk data yang berbeda.',
        },
        409
      );
    }
    const existing = await getFirestoreDocument(config, accessToken, `${wsPath}/${name}/${docId}`);
    return jsonResponse({
      success: true,
      deduplicated: true,
      data: existing ? { id: existing.id, ...existing.data } : { id: docId, ...fields },
    });
  }

  const nowIso = new Date().toISOString();
  const docData: Record<string, unknown> = {
    workspaceId: config.workspaceId,
    ...fields,
    createdBy: 'planner-agent',
    updatedBy: 'planner-agent',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const created = await createFirestoreDocument(
    config,
    accessToken,
    `${wsPath}/${name}`,
    docId,
    docData,
    ['createdAt', 'updatedAt']
  );

  let budgetSync: Record<string, unknown> | null = null;
  if (name === 'vendors') {
    const sync = buildVendorBudgetSync(fields, docId);
    if (sync) {
      const budgetId = `budget-${docId}`;
      const existingBudget = await getFirestoreDocument(
        config,
        accessToken,
        `${wsPath}/budgetItems/${budgetId}`
      );
      await upsertFirestoreDocument(
        config,
        accessToken,
        `${wsPath}/budgetItems/${budgetId}`,
        {
          workspaceId: config.workspaceId,
          ...sync,
          createdBy: existingBudget ? asString(existingBudget.data.createdBy) || 'planner-agent' : 'planner-agent',
          updatedBy: 'planner-agent',
          ...(existingBudget ? {} : { createdAt: nowIso }),
          updatedAt: nowIso,
        },
        ['createdAt', 'updatedAt']
      );
      budgetSync = { budgetItemId: budgetId, ...sync };
    }
  }

  await upsertFirestoreDocument(
    config,
    accessToken,
    metaPath,
    {
      collection: name,
      docId,
      payloadHash,
      createdAt: nowIso,
    },
    ['createdAt']
  );

  const saved = await getFirestoreDocument(config, accessToken, `${wsPath}/${name}/${docId}`);
  return jsonResponse(
    {
      success: true,
      deduplicated: created === 'exists',
      data: saved ? { id: saved.id, ...saved.data } : { id: docId, ...fields },
      ...(budgetSync ? { budgetSync } : {}),
    },
    created === 'exists' ? 200 : 201
  );
}

// ---------------------------------------------------------------------------
// Validasi terhadap plannerOptions + Tahap 3: ubah data (PATCH)
// ---------------------------------------------------------------------------

const OPTION_CHECKS: Partial<
  Record<AgentCreatableCollection, { field: string; group: string; match: 'key' | 'label' }>
> = {
  vendors: { field: 'categoryId', group: 'budgetCategory', match: 'key' },
  budgetItems: { field: 'categoryId', group: 'budgetCategory', match: 'key' },
  seserahanItems: { field: 'categoryId', group: 'seserahanCategory', match: 'key' },
  timelineEvents: { field: 'phase', group: 'timelinePhase', match: 'label' },
  guests: { field: 'hubungan', group: 'guestRelation', match: 'label' },
};

async function validateAgainstOptions(
  collection: AgentCreatableCollection,
  fields: Record<string, string | number | boolean>,
  accessToken: string,
  env: WorkerEnv
): Promise<Response | null> {
  const check = OPTION_CHECKS[collection];
  if (!check || fields[check.field] === undefined) return null;
  const config = getFirestoreRestConfig(env);
  const options = await listFirestoreCollection(
    config,
    accessToken,
    `workspaces/${config.workspaceId}/plannerOptions`
  );
  const allowed = options
    .filter((o) => o.data.group === check.group)
    .map((o) => asString(o.data[check.match]));
  if (allowed.length > 0 && !allowed.includes(asString(fields[check.field]))) {
    return jsonResponse(
      {
        success: false,
        error: `${check.field} "${fields[check.field]}" tidak ada di daftar yang valid.`,
        details: allowed,
      },
      422
    );
  }
  return null;
}

/** Validasi PATCH: hanya field yang dikirim, semua harus dikenal dan valid. */
export function validateAgentPatch(
  collection: AgentCreatableCollection,
  body: unknown
): AgentCreateValidation {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, errors: ['Body harus berupa objek JSON.'] };
  }
  const input = body as Record<string, unknown>;
  if (Object.keys(input).length === 0) {
    return { ok: false, errors: ['Tidak ada field yang diubah.'] };
  }
  const nullFields = Object.entries(input)
    .filter(([, v]) => v === null || v === undefined)
    .map(([k]) => k);
  if (nullFields.length > 0) {
    return {
      ok: false,
      errors: nullFields.map(
        (k) => `Field "${k}" tidak boleh null. Kirim nilai kosong yang valid atau jangan kirim field-nya.`
      ),
    };
  }
  // Pakai validator create dengan required dimatikan lewat trik: isi field
  // wajib yang tidak dikirim dengan nilai dummy valid, lalu buang hasilnya.
  const specs = CREATE_FIELD_SPECS[collection];
  const filled: Record<string, unknown> = { ...input };
  for (const [key, spec] of Object.entries(specs)) {
    if (spec.required && filled[key] === undefined) {
      filled[key] =
        spec.kind === 'int' ? spec.min ?? 1 : spec.kind === 'enum' ? spec.values?.[0] : 'x';
    }
  }
  const result = validateAgentCreate(collection, filled);
  if (!('data' in result)) return result;
  const data: Record<string, string | number | boolean> = {};
  for (const key of Object.keys(input)) {
    if (result.data[key] !== undefined) {
      data[key] = result.data[key];
    }
  }
  return { ok: true, data };
}

const DEADLINE_FIELDS: Partial<Record<AgentCreatableCollection, string>> = {
  tasks: 'dueDate',
  timelineEvents: 'date',
  vendors: 'paymentDeadline',
  budgetItems: 'deadline',
};

async function syncVendorBudgetAfterPatch(
  vendor: Record<string, unknown>,
  vendorId: string,
  accessToken: string,
  env: WorkerEnv,
  nowIso: string
): Promise<Record<string, unknown> | null> {
  const config = getFirestoreRestConfig(env);
  const wsPath = `workspaces/${config.workspaceId}`;
  // Vendor yang dulu disinkron dari web punya ID anggaran acak dengan
  // field vendorId, jadi cari berdasarkan vendorId dulu agar tidak dobel.
  const allBudget = await listFirestoreCollection(config, accessToken, `${wsPath}/budgetItems`);
  const linkedBudget = allBudget.find((b) => asString(b.data.vendorId) === vendorId);
  const budgetId = linkedBudget ? linkedBudget.id : `budget-${vendorId}`;
  const existingBudget =
    linkedBudget ??
    (await getFirestoreDocument(config, accessToken, `${wsPath}/budgetItems/${budgetId}`));

  const dealStatus = asString(vendor.dealStatus);
  if (dealStatus === 'Deal') {
    const sync = buildVendorBudgetSync(
      vendor as Record<string, string | number | boolean>,
      vendorId
    );
    if (!sync) return null;
    await upsertFirestoreDocument(
      config,
      accessToken,
      `${wsPath}/budgetItems/${budgetId}`,
      {
        workspaceId: config.workspaceId,
        ...sync,
        createdBy: existingBudget
          ? asString(existingBudget.data.createdBy) || 'planner-agent'
          : 'planner-agent',
        updatedBy: 'planner-agent',
        ...(existingBudget ? {} : { createdAt: nowIso }),
        updatedAt: nowIso,
      },
      ['createdAt', 'updatedAt']
    );
    return { budgetItemId: budgetId, ...sync };
  }

  if (dealStatus === 'Batal' && existingBudget) {
    // Nolkan anggaran terkait agar tidak terhitung dan tidak memicu pengingat.
    const zeroed = {
      realisasi: 0,
      dpLunas: 0,
      status: 'Belum',
      deadline: '',
      lastNotifiedDate: '',
      notes: 'Vendor dibatalkan.',
    };
    await upsertFirestoreDocument(
      config,
      accessToken,
      `${wsPath}/budgetItems/${budgetId}`,
      { ...zeroed, updatedBy: 'planner-agent', updatedAt: nowIso },
      ['updatedAt']
    );
    return { budgetItemId: budgetId, ...zeroed };
  }

  return null;
}

async function handleAgentPatch(
  request: Request,
  env: WorkerEnv,
  segments: string[],
  accessToken: string
): Promise<Response> {
  if (segments.length !== 5 || segments[2] !== 'collections') {
    return jsonResponse({ success: false, error: 'Rute agent tidak ditemukan.' }, 404);
  }
  const name = decodeURIComponent(segments[3]);
  const id = decodeURIComponent(segments[4]);
  if (!isAgentCreatableCollection(name)) {
    return jsonResponse(
      { success: false, error: `Koleksi "${name}" tidak bisa diubah agent.` },
      403
    );
  }
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
    return jsonResponse({ success: false, error: 'ID dokumen tidak valid.' }, 400);
  }

  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY_BYTES) {
    return jsonResponse({ success: false, error: 'Body terlalu besar.' }, 413);
  }
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ success: false, error: 'Body harus JSON yang valid.' }, 400);
  }

  const validation = validateAgentPatch(name, body);
  if (!('data' in validation)) {
    return jsonResponse(
      { success: false, error: 'Data tidak valid.', details: validation.errors },
      422
    );
  }
  const patch = validation.data;

  const optionError = await validateAgainstOptions(name, patch, accessToken, env);
  if (optionError) return optionError;

  const config = getFirestoreRestConfig(env);
  const wsPath = `workspaces/${config.workspaceId}`;
  const existing = await getFirestoreDocument(config, accessToken, `${wsPath}/${name}/${id}`);
  if (!existing) {
    return jsonResponse({ success: false, error: 'Dokumen tidak ditemukan.' }, 404);
  }

  const nowIso = new Date().toISOString();
  const update: Record<string, unknown> = {
    ...patch,
    updatedBy: 'planner-agent',
    updatedAt: nowIso,
  };
  // Deadline berubah: reset catatan notifikasi agar pengingat baru terkirim.
  const deadlineField = DEADLINE_FIELDS[name];
  if (
    deadlineField &&
    patch[deadlineField] !== undefined &&
    patch[deadlineField] !== asString(existing.data[deadlineField])
  ) {
    update.lastNotifiedDate = '';
  }

  await upsertFirestoreDocument(
    config,
    accessToken,
    `${wsPath}/${name}/${id}`,
    update,
    ['updatedAt']
  );

  let budgetSync: Record<string, unknown> | null = null;
  if (name === 'vendors') {
    budgetSync = await syncVendorBudgetAfterPatch(
      { ...existing.data, ...patch },
      id,
      accessToken,
      env,
      nowIso
    );
  }

  const saved = await getFirestoreDocument(config, accessToken, `${wsPath}/${name}/${id}`);
  return jsonResponse({
    success: true,
    data: saved ? { id: saved.id, ...saved.data } : { id, ...existing.data, ...patch },
    ...(budgetSync ? { budgetSync } : {}),
  });
}
