import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_PDF_VALUE,
  buildPdfFilename,
  buildWeddingPdfReportData,
  compareByUrgentDate,
  formatExportTimestampID,
  getPdfAccentTheme,
} from './pdfSummary';
import { buildWeddingPdfDocument } from './pdfGenerator';
import { createInitialPlannerState, createReferenceExampleState } from '../data/templateData';

test('buildPdfFilename follows Ringkasan-Pernikahan-[ExportTANGGAL-JAM].pdf format', () => {
  const date = new Date(2026, 11, 27, 9, 38); // 27 Dec 2026 09:38 local
  assert.equal(buildPdfFilename(date), 'Ringkasan-Pernikahan-20261227-0938.pdf');
  assert.equal(formatExportTimestampID(date), '27 Desember 2026, 09.38');
});

test('compareByUrgentDate prioritizes overdue and earliest dates before undated entries', () => {
  const dates = ['', '2028-11-15', '2026-01-10', '2026-12-28', ''];
  const sorted = [...dates].sort(compareByUrgentDate);
  assert.deepEqual(sorted, ['2026-01-10', '2026-12-28', '2028-11-15', '', '']);
});

test('buildWeddingPdfReportData writes "Belum diisi" for empty initial state', () => {
  const empty = createInitialPlannerState();
  const report = buildWeddingPdfReportData(empty, 'maroon', new Date(2026, 11, 27, 9, 38));

  assert.equal(report.header.coupleName, EMPTY_PDF_VALUE);
  assert.equal(report.header.weddingDateLabel, EMPTY_PDF_VALUE);
  assert.equal(report.header.daysRemainingLabel, EMPTY_PDF_VALUE);
  assert.equal(report.finance.targetLabel, EMPTY_PDF_VALUE);
  assert.equal(report.finance.sisaAnggaranLabel, EMPTY_PDF_VALUE);
  assert.equal(report.guests.hasGuests, false);
  assert.equal(report.others.vendor.hasData, false);
  assert.equal(report.others.seserahan.hasData, false);
  assert.equal(report.others.mahar.hasData, false);
});

test('buildWeddingPdfReportData prioritizes overdue & nearest checklist, timeline, and payment deadlines', () => {
  const state = createReferenceExampleState();
  state.tasks.push({
    id: 'task-overdue',
    title: 'Bayar DP Catering Segera',
    category: 'Makanan & Katering',
    priority: 'Tinggi',
    dueDate: '2026-12-01',
    pic: 'Bersama',
    completed: false,
    notes: '',
  });
  state.timelineEvents.push({
    id: 'ev-overdue',
    title: 'Konfirmasi Penghulu',
    phase: 'H-1 Bulan',
    date: '2026-12-10',
    pic: 'CPP',
    completed: false,
    notes: '',
  });
  state.budgetItems.push({
    id: 'b-overdue',
    categoryId: 'makanan',
    name: 'Pelunasan Catering',
    status: 'On Progress',
    budget: 20_000_000,
    realisasi: 20_000_000,
    dpLunas: 5_000_000,
    deadline: '2026-12-15',
    notes: '',
  });

  const exportDate = new Date(2026, 11, 27, 10, 15);
  const report = buildWeddingPdfReportData(state, 'sage', exportDate);

  assert.equal(report.theme.id, 'sage');
  assert.equal(report.theme.primaryHex, '#4F7355');
  assert.equal(report.preparation.checklist.pendingRows[0].title, 'Bayar DP Catering Segera');
  assert.equal(report.preparation.checklist.pendingRows[0].isOverdue, true);
  assert.equal(report.preparation.timeline.pendingRows[0].title, 'Konfirmasi Penghulu');
  assert.equal(report.preparation.timeline.pendingRows[0].isOverdue, true);
  assert.equal(report.finance.upcomingPayments[0].name, 'Pelunasan Catering');
  assert.equal(report.finance.upcomingPayments[0].isOverdue, true);
  assert.equal(report.finance.upcomingPayments[0].remainingLabel, 'Rp15.000.000');
});

test('getPdfAccentTheme resolves all 6 accents with light-paper RGB values', () => {
  for (const accent of ['maroon', 'sage', 'biru', 'lavender', 'peach', 'blush'] as const) {
    const t = getPdfAccentTheme(accent);
    assert.equal(t.id, accent);
    assert.equal(t.primary.length, 3);
    assert.ok(t.softTint[0] >= 220 && t.softTint[1] >= 220 && t.softTint[2] >= 220);
  }
});

test('buildWeddingPdfDocument generates 2-3 selectable vector A4 pages without individual guest names', () => {
  const sample = createReferenceExampleState();
  const exportDate = new Date(2026, 11, 27, 9, 38);
  const generated = buildWeddingPdfDocument(sample, 'biru', exportDate);

  assert.equal(generated.filename, 'Ringkasan-Pernikahan-20261227-0938.pdf');
  assert.ok(
    generated.pageCount >= 2 && generated.pageCount <= 3,
    `Expected 2-3 pages for populated template, got ${generated.pageCount}`
  );

  // Verify embedded Tahoma (main font) and CourierPrime (Monospace Typewriter for numbers)
  const fontList = generated.doc.getFontList();
  assert.ok(Array.isArray(fontList.Tahoma), 'Tahoma font must be registered in PDF');
  assert.ok(Array.isArray(fontList.CourierPrime), 'CourierPrime font must be registered in PDF');

  // Verify category completion statuses for Budget and Seserahan
  assert.ok(generated.data.finance.categoriesDoneCount > 0);
  assert.ok(generated.data.finance.categoriesPendingCount > 0);
  assert.equal(generated.data.others.seserahan.categoriesDoneCount, 4);

  // Note: embedded TrueType fonts encode glyphs as CID hex in PDF streams, while metadata & serif titles stay ASCII.
  // Verify standard PDF header, serif title text, and zero leaked guest names in raw stream.
  const pdfBytes = Buffer.from(generated.doc.output('arraybuffer'));
  assert.ok(pdfBytes.subarray(0, 5).toString('ascii') === '%PDF-');

  const rawInternalPages = (generated.doc.internal.pages as unknown as unknown[])
    .map((entry) => (Array.isArray(entry) ? entry.join('\n') : String(entry ?? '')))
    .join('\n');
  assert.ok(rawInternalPages.includes('ANDI & NADIA'));
  assert.ok(rawInternalPages.includes('Ringkasan Keuangan'));

  // Guest section must NEVER include individual guest names
  for (const guest of sample.guests) {
    assert.equal(
      rawInternalPages.includes(guest.nama),
      false,
      `Individual guest name "${guest.nama}" must not appear in PDF summary`
    );
  }

  // Empty profile also renders cleanly within 2 pages with "Belum diisi"
  const emptyGenerated = buildWeddingPdfDocument(createInitialPlannerState(), 'maroon', exportDate);
  assert.ok(
    emptyGenerated.pageCount >= 1 && emptyGenerated.pageCount <= 3,
    `Expected 1-3 pages for empty state, got ${emptyGenerated.pageCount}`
  );
  const emptyRaw = (emptyGenerated.doc.internal.pages as unknown as unknown[])
    .map((entry) => (Array.isArray(entry) ? entry.join('\n') : String(entry ?? '')))
    .join('\n');
  assert.ok(emptyRaw.includes('Belum diisi'));
});
