import test from 'node:test';
import assert from 'node:assert/strict';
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
import { createInitialPlannerState, createReferenceExampleState } from '../data/templateData';

test('formatIDR formats positive, zero, and negative Indonesian Rupiah values', () => {
  assert.equal(formatIDR(0), 'Rp0');
  assert.equal(formatIDR(10000000), 'Rp10.000.000');
  assert.equal(formatIDR(116650000), 'Rp116.650.000');
  assert.equal(formatIDR(-16650000), '-Rp16.650.000');
  assert.equal(formatIDR(312000), 'Rp312.000');
});

test('formatGuestSideLabel and formatPicLabel map stored CPW/CPP codes to readable Indonesian labels', () => {
  assert.equal(formatGuestSideLabel('CPW'), 'Pihak Wanita');
  assert.equal(formatGuestSideLabel('CPP'), 'Pihak Pria');
  assert.equal(formatPicLabel('CPW'), 'Pihak Wanita');
  assert.equal(formatPicLabel('CPP'), 'Pihak Pria');
  assert.equal(formatPicLabel('Bersama'), 'Bersama');
});

test('formatDateID formats ISO dates to Indonesian short and full formats', () => {
  assert.equal(formatDateID('2026-12-24'), '24 Des 2026');
  assert.equal(formatDateID('2026-12-24', true), '24 Desember 2026');
  assert.equal(formatDateID(''), 'Belum ditentukan');
});

test('calculateDaysRemaining computes accurate SISA HARI countdown', () => {
  const ref = new Date(2026, 8, 2); // 2 Sep 2026 -> 113 days before 24 Des 2026
  assert.equal(calculateDaysRemaining('2026-12-24', ref), 113);
  assert.equal(calculateDaysRemaining('2026-09-02', ref), 0);
  assert.equal(calculateDaysRemaining(''), null);
});

test('computeBudgetItemBalance matches spreadsheet SISA PEMBAYARAN formula', () => {
  const sisa = computeBudgetItemBalance(5000000, 2000000);
  assert.equal(sisa.state, 'sisa');
  assert.equal(sisa.remaining, 3000000);
  assert.equal(sisa.label, 'Sisa Rp3.000.000');

  const lunas = computeBudgetItemBalance(13000000, 13000000);
  assert.equal(lunas.state, 'lunas');
  assert.equal(lunas.remaining, 0);
  assert.equal(lunas.label, 'Lunas');

  const empty = computeBudgetItemBalance(0, 0);
  assert.equal(empty.state, 'unpaid-empty');
  assert.equal(empty.remaining, 0);
});

test('computeBudgetSummary aggregates category subtotals and over-budget difference', () => {
  const summary = computeBudgetSummary(10000000, [
    {
      id: '1',
      categoryId: 'tempat',
      name: 'Venue',
      status: 'Done',
      budget: 5000000,
      realisasi: 5000000,
      dpLunas: 2000000,
      deadline: '2026-11-15',
      notes: '',
    },
    {
      id: '2',
      categoryId: 'tempat',
      name: 'Dekor',
      status: 'Done',
      budget: 8000000,
      realisasi: 8000000,
      dpLunas: 8000000,
      deadline: '',
      notes: '',
    },
  ]);

  assert.equal(summary.totalBudgetItems, 13000000);
  assert.equal(summary.totalRealisasi, 13000000);
  assert.equal(summary.sisaAnggaran, -3000000);
  assert.equal(summary.isOverBudget, true);
  assert.equal(summary.totalDpLunas, 10000000);
  assert.equal(summary.totalSisaPembayaran, 3000000);

  const tempat = summary.categories.find((c) => c.categoryId === 'tempat');
  assert.ok(tempat);
  assert.equal(tempat.totalRealisasi, 13000000);
  assert.equal(tempat.allDone, true);
});

test('computeSeserahanSummary replicates video totals (Rp3.785.000 realisasi, Rp6.215.000 sisa)', () => {
  const example = createReferenceExampleState();
  const summary = computeSeserahanSummary(
    example.profile.seserahanBudget,
    example.seserahanItems
  );

  assert.equal(summary.budgetSeserahan, 10000000);
  assert.equal(summary.totalRealisasi, 3785000);
  assert.equal(summary.sisaBudget, 6215000);
  assert.equal(summary.isOverBudget, false);
});

test('computeGuestSummary computes Informasi Tamu and KURSI YANG DIBUTUHKAN', () => {
  const summary = computeGuestSummary([
    {
      id: 'g1',
      nama: 'Sasa & Suami',
      tamuDari: 'CPW',
      hubungan: 'Teman Kerja',
      jenisUndangan: 'Cetak',
      jumlahTamu: 2,
      status: 'Terkirim',
      rsvpStatus: 'Hadir',
      keterangan: '',
    },
    {
      id: 'g2',
      nama: 'Budi',
      tamuDari: 'CPP',
      hubungan: 'Teman Kerja',
      jenisUndangan: 'Digital',
      jumlahTamu: 1,
      status: 'Belum',
      rsvpStatus: 'Menunggu',
      keterangan: '',
    },
    {
      id: 'g3',
      nama: 'Andi dan keluarga',
      tamuDari: 'CPP',
      hubungan: 'Keluarga',
      jenisUndangan: 'Cetak',
      jumlahTamu: 3,
      status: 'Terkirim',
      rsvpStatus: 'Hadir',
      keterangan: '',
    },
  ]);

  assert.equal(summary.totalTamuEntries, 3);
  assert.equal(summary.undanganCetak, 2);
  assert.equal(summary.undanganDigital, 1);
  assert.equal(summary.terkirim, 2);
  assert.equal(summary.belumTerkirim, 1);
  assert.equal(summary.kursiDibutuhkan, 6);
  assert.equal(summary.terkirimPercent, 66.7);
  assert.equal(summary.belumPercent, 33.3);
});

test('computeKuaSummary reproduces video Rp312.000 per side', () => {
  const example = createReferenceExampleState();
  const summary = computeKuaSummary(example.kuaRequirements, example.kuaWorkflowSteps);

  assert.equal(summary.cpwTotalCost, 312000);
  assert.equal(summary.cppTotalCost, 312000);
  assert.equal(summary.combinedCost, 624000);
  assert.equal(summary.cpwTotalCount, 13);
  assert.equal(summary.cppTotalCount, 13);
});

test('computeMaharSummary and computeVendorSummary compute accurate balances', () => {
  const example = createReferenceExampleState();
  const mahar = computeMaharSummary(example.maharItems);
  assert.equal(mahar.totalAnggaran, 23750000);
  assert.equal(mahar.totalRealisasi, 22800000);
  assert.equal(mahar.selisih, 950000);

  const vendor = computeVendorSummary(example.vendors);
  assert.equal(vendor.totalVendors, 2);
  assert.equal(vendor.dealCount, 2);
  assert.equal(vendor.totalAgreed, 45000000);
  assert.equal(vendor.totalDeposit, 22000000);
  assert.equal(vendor.totalRemaining, 23000000);
});

test('createInitialPlannerState starts clean without fabricated personal items', () => {
  const initial = createInitialPlannerState();
  assert.equal(initial.budgetItems.length, 0);
  assert.equal(initial.guests.length, 0);
  assert.equal(initial.seserahanItems.length, 0);
  assert.equal(initial.kuaRequirements.length, 26); // 13 CPW + 13 CPP official checklist rows
  assert.equal(initial.kuaWorkflowSteps.length, 10); // 5 CPW + 5 CPP workflow steps

  const progress = computeOverallProgress(initial);
  assert.equal(progress.percent, 0);
});

test('createReferenceExampleState uses ANDI & NADIA with year 2028 schedule', () => {
  const example = createReferenceExampleState();
  assert.equal(example.profile.groomName, 'ANDI');
  assert.equal(example.profile.brideName, 'NADIA');
  assert.ok(example.profile.weddingDate.startsWith('2028-'));
  assert.ok(example.budgetItems.every((item) => !item.deadline || item.deadline.startsWith('2028-')));
  assert.ok(example.tasks.every((task) => !task.dueDate || task.dueDate.startsWith('2028-')));
  assert.ok(example.timelineEvents.every((ev) => !ev.date || ev.date.startsWith('2028-')));
});
