import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAgentSummary,
  buildVendorBudgetSync,
  checkAgentRateLimit,
  constantTimeTokenEqual,
  isAgentCreatableCollection,
  isAgentReadableCollection,
  parseAgentLimit,
  validateAgentCreate,
  validateAgentPatch,
} from './agentApi';

test('hanya koleksi planner yang boleh dibaca agent', () => {
  assert.equal(isAgentReadableCollection('vendors'), true);
  assert.equal(isAgentReadableCollection('tasks'), true);
  assert.equal(isAgentReadableCollection('plannerOptions'), true);
  assert.equal(isAgentReadableCollection('notificationRecipients'), false);
  assert.equal(isAgentReadableCollection('notificationMeta'), false);
  assert.equal(isAgentReadableCollection(''), false);
});

test('token dibandingkan dengan benar', async () => {
  assert.equal(await constantTimeTokenEqual('rahasia-123', 'rahasia-123'), true);
  assert.equal(await constantTimeTokenEqual('rahasia-123', 'rahasia-124'), false);
  assert.equal(await constantTimeTokenEqual('', 'rahasia-123'), false);
});

test('limit dibatasi 1..500 dengan default 200', () => {
  assert.equal(parseAgentLimit(null), 200);
  assert.equal(parseAgentLimit('abc'), 200);
  assert.equal(parseAgentLimit('0'), 200);
  assert.equal(parseAgentLimit('50'), 50);
  assert.equal(parseAgentLimit('99999'), 500);
});

test('rate limit menolak setelah batas per menit', () => {
  const key = 'test-ip';
  const now = 1_000_000;
  for (let i = 0; i < 60; i += 1) {
    assert.equal(checkAgentRateLimit(key, now + i), true);
  }
  assert.equal(checkAgentRateLimit(key, now + 100), false);
  // Setelah jendela lewat, boleh lagi.
  assert.equal(checkAgentRateLimit(key, now + 61_000), true);
});

test('ringkasan menghitung vendor belum lunas dan total anggaran', () => {
  const summary = buildAgentSummary({
    profile: {
      groomName: 'A',
      brideName: 'B',
      weddingDate: '2027-01-01',
      weddingBudget: 100_000_000,
      seserahanBudget: 10_000_000,
    },
    collections: {
      vendors: [
        {
          id: 'v1',
          docPath: 'workspaces/main/vendors/v1',
          data: { name: 'Foto', dealStatus: 'Deal', agreedPrice: 5_000_000, deposit: 2_000_000, paymentDeadline: '2026-12-01' },
        },
        {
          id: 'v2',
          docPath: 'workspaces/main/vendors/v2',
          data: { name: 'Dekor', dealStatus: 'Batal', agreedPrice: 8_000_000, deposit: 0 },
        },
        {
          id: 'v3',
          docPath: 'workspaces/main/vendors/v3',
          data: { name: 'Gedung', dealStatus: 'Deal', agreedPrice: 15_000_000, deposit: 15_000_000 },
        },
      ],
      budgetItems: [
        {
          id: 'b1',
          docPath: 'workspaces/main/budgetItems/b1',
          data: { budget: 6_000_000, realisasi: 5_000_000, dpLunas: 2_000_000 },
        },
      ],
      tasks: [
        {
          id: 't1',
          docPath: 'workspaces/main/tasks/t1',
          data: { title: 'Ambil dokumen', dueDate: '2026-12-10', priority: 'Tinggi', pic: 'CPP', completed: false },
        },
        {
          id: 't2',
          docPath: 'workspaces/main/tasks/t2',
          data: { title: 'Selesai', dueDate: '2026-12-01', completed: true },
        },
      ],
    },
  }) as {
    counts: Record<string, number>;
    budgetTotals: { budget: number; realisasi: number; dpLunas: number };
    unpaidVendors: Array<{ name: string; remaining: number }>;
    openTasks: Array<{ title: string }>;
  };

  assert.equal(summary.counts.vendors, 3);
  assert.deepEqual(summary.budgetTotals, { budget: 6_000_000, realisasi: 5_000_000, dpLunas: 2_000_000 });
  assert.equal(summary.unpaidVendors.length, 1);
  assert.equal(summary.unpaidVendors[0].name, 'Foto');
  assert.equal(summary.unpaidVendors[0].remaining, 3_000_000);
  assert.equal(summary.openTasks.length, 1);
  assert.equal(summary.openTasks[0].title, 'Ambil dokumen');
});

test('tahap 2 koleksi inti bisa ditambah', () => {
  assert.equal(isAgentCreatableCollection('tasks'), true);
  assert.equal(isAgentCreatableCollection('timelineEvents'), true);
  assert.equal(isAgentCreatableCollection('vendors'), true);
  assert.equal(isAgentCreatableCollection('notificationRecipients'), false);
});

test('validasi tugas mengisi default dan menolak field asing', () => {
  const ok = validateAgentCreate('tasks', { title: 'Ambil dokumen KUA', dueDate: '2027-01-04' });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.data.category, 'Umum');
    assert.equal(ok.data.priority, 'Sedang');
    assert.equal(ok.data.pic, 'Bersama');
    assert.equal(ok.data.completed, false);
  }
  const bad = validateAgentCreate('tasks', { title: 'X', idempotencyKey: 'abc' });
  assert.equal(bad.ok, false);
  const noTitle = validateAgentCreate('tasks', { dueDate: '2027-01-04' });
  assert.equal(noTitle.ok, false);
  const badDate = validateAgentCreate('tasks', { title: 'X', dueDate: '2027-02-30' });
  assert.equal(badDate.ok, false);
});

test('validasi vendor menolak status dan angka yang salah', () => {
  const ok = validateAgentCreate('vendors', {
    name: 'Foto A',
    categoryId: 'dokumentasi',
    estimatedPrice: 5_000_000,
    agreedPrice: 4_500_000,
    deposit: 1_000_000,
    dealStatus: 'Deal',
    paymentDeadline: '2027-02-01',
  });
  assert.equal(ok.ok, true);
  assert.equal(
    validateAgentCreate('vendors', { name: 'A', categoryId: 'x', dealStatus: 'Survey' }).ok,
    false
  );
  assert.equal(
    validateAgentCreate('vendors', { name: 'A', categoryId: 'x', deposit: -1 }).ok,
    false
  );
  assert.equal(validateAgentCreate('vendors', { name: 'A' }).ok, false);
});

test('sinkronisasi vendor deal ke anggaran memakai mapping web', () => {
  const sync = buildVendorBudgetSync(
    {
      name: 'Foto A',
      categoryId: 'dokumentasi',
      packageDesc: 'Paket foto+video',
      notes: '',
      estimatedPrice: 5_000_000,
      agreedPrice: 4_500_000,
      deposit: 1_000_000,
      paymentDeadline: '2027-02-01',
      dealStatus: 'Deal',
    },
    'vn-123'
  );
  assert.deepEqual(sync, {
    categoryId: 'dokumentasi',
    name: 'Foto A',
    status: 'On Progress',
    budget: 5_000_000,
    realisasi: 4_500_000,
    dpLunas: 1_000_000,
    deadline: '2027-02-01',
    notes: 'Paket foto+video',
    vendorId: 'vn-123',
  });
  const lunas = buildVendorBudgetSync(
    { name: 'A', categoryId: 'x', estimatedPrice: 1, agreedPrice: 2, deposit: 2, dealStatus: 'Deal' },
    'vn-1'
  );
  assert.equal(lunas?.status, 'Done');
  assert.equal(
    buildVendorBudgetSync({ name: 'A', categoryId: 'x', dealStatus: 'Survei' }, 'vn-2'),
    null
  );
});

test('tahap 4 koleksi bisa ditambah, plannerOptions dan penerima email tidak', () => {
  assert.equal(isAgentCreatableCollection('guests'), true);
  assert.equal(isAgentCreatableCollection('seserahanItems'), true);
  assert.equal(isAgentCreatableCollection('maharItems'), true);
  assert.equal(isAgentCreatableCollection('kuaRequirements'), true);
  assert.equal(isAgentCreatableCollection('budgetItems'), true);
  assert.equal(isAgentCreatableCollection('plannerOptions'), false);
  assert.equal(isAgentCreatableCollection('notificationRecipients'), false);
});

test('validasi tamu dan kua', () => {
  const guest = validateAgentCreate('guests', {
    nama: 'Keluarga A',
    tamuDari: 'CPP',
    hubungan: 'Keluarga',
    jumlahTamu: 2,
  });
  assert.equal(guest.ok, true);
  assert.equal(
    validateAgentCreate('guests', { nama: 'A', tamuDari: 'Bersama', hubungan: 'Keluarga' }).ok,
    false
  );
  assert.equal(
    validateAgentCreate('guests', { nama: 'A', tamuDari: 'CPP', hubungan: 'Keluarga', jumlahTamu: 0 }).ok,
    false
  );
  assert.equal(
    validateAgentCreate('kuaRequirements', { side: 'CPW', order: 1, label: 'KTP' }).ok,
    true
  );
  assert.equal(
    validateAgentCreate('kuaRequirements', { side: 'CPW', order: 0, label: 'KTP' }).ok,
    false
  );
});

test('validasi patch hanya field yang dikirim', () => {
  const ok = validateAgentPatch('vendors', { dealStatus: 'Batal' });
  assert.equal(ok.ok, true);
  if ('data' in ok) assert.deepEqual(ok.data, { dealStatus: 'Batal' });
  assert.equal(validateAgentPatch('vendors', {}).ok, false);
  assert.equal(validateAgentPatch('vendors', { createdBy: 'x' }).ok, false);
  assert.equal(validateAgentPatch('tasks', { completed: 'ya' }).ok, false);
  const dp = validateAgentPatch('vendors', { deposit: 2_000_000 });
  assert.equal(dp.ok, true);
});

test('patch menolak nilai null', () => {
  assert.equal(validateAgentPatch('budgetItems', { vendorId: null }).ok, false);
  assert.equal(validateAgentPatch('vendors', { notes: null }).ok, false);
  assert.equal(validateAgentPatch('budgetItems', { vendorId: 'vn-1' }).ok, true);
});
