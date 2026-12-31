import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PlannerState } from '../types/planner';
import { AccentId } from './theme';
import {
  CategoryCompletionState,
  EMPTY_PDF_VALUE,
  PdfKuaHighlightItem,
  PdfPrepDoneRow,
  RgbTuple,
  WeddingPdfReportData,
  buildWeddingPdfReportData,
  sanitizePdfText,
} from './pdfSummary';
import {
  PDF_FONT_MAIN,
  PDF_FONT_MONO,
  PDF_FONT_SERIF,
  registerPdfFonts,
} from './pdfFonts';

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 16;
const MARGIN_TOP = 15;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const PAGE_BOTTOM_Y = 276;
const FOOTER_RULE_Y = 282;
const FOOTER_TEXT_Y = 287.5;

// Exported PDFs always render on a light paper surface regardless of app dark mode.
const WHITE: RgbTuple = [255, 255, 255];
const SURFACE_SUBTLE: RgbTuple = [248, 246, 247];
const BORDER_COLOR: RgbTuple = [229, 220, 224];
const BORDER_SUBTLE: RgbTuple = [238, 232, 235];
const TRACK_COLOR: RgbTuple = [234, 226, 229];
const INK: RgbTuple = [29, 25, 27];
const INK_MUTED: RgbTuple = [87, 77, 81];

const SUCCESS_COLOR: RgbTuple = [31, 107, 72];
const WARNING_COLOR: RgbTuple = [146, 82, 14];
const DANGER_COLOR: RgbTuple = [180, 35, 52];

interface AutoTableDoc extends jsPDF {
  lastAutoTable?: {
    finalY: number;
  };
}

export interface GeneratedWeddingPdf {
  doc: jsPDF;
  filename: string;
  pageCount: number;
  data: WeddingPdfReportData;
}

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  const autoDoc = doc as AutoTableDoc;
  return autoDoc.lastAutoTable?.finalY ?? fallbackY;
}

function statusColorFor(state: CategoryCompletionState): RgbTuple {
  if (state === 'Selesai') return SUCCESS_COLOR;
  if (state === 'Belum') return WARNING_COLOR;
  return INK_MUTED;
}

function drawProgressBar(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  height: number,
  percent: number,
  fillColor: RgbTuple
): void {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = height / 2;
  doc.setFillColor(...TRACK_COLOR);
  doc.roundedRect(x, y, width, height, radius, radius, 'F');
  if (clamped > 0) {
    const fillW = Math.max(height, (width * clamped) / 100);
    doc.setFillColor(...fillColor);
    doc.roundedRect(x, y, Math.min(width, fillW), height, radius, radius, 'F');
  }
}

function drawEmptyNotice(doc: jsPDF, y: number, message: string): number {
  const boxH = 9.5;
  doc.setFillColor(...SURFACE_SUBTLE);
  doc.setDrawColor(...BORDER_SUBTLE);
  doc.setLineWidth(0.25);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 1.4, 1.4, 'FD');

  doc.setFont(PDF_FONT_MAIN, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...INK_MUTED);
  doc.text(sanitizePdfText(message), MARGIN_X + 3.5, y + 6);
  return y + boxH + 3.5;
}

function measureDoneListHeight(
  doc: jsPDF,
  rows: PdfPrepDoneRow[],
  overflowCount: number
): number {
  if (rows.length === 0) return 10.5;
  let h = 6.5;
  doc.setFont(PDF_FONT_MAIN, 'normal');
  doc.setFontSize(7.6);
  for (const row of rows) {
    const lineText = `${row.title}  (${row.meta})`;
    const lines = doc.splitTextToSize(sanitizePdfText(lineText), CONTENT_W - 10) as string[];
    h += Math.max(1, lines.length) * 3.6 + 1.1;
  }
  if (overflowCount > 0) h += 4.2;
  return h + 3.5;
}

function drawDoneList(
  doc: jsPDF,
  y: number,
  doneCount: number,
  rows: PdfPrepDoneRow[],
  overflowCount: number
): number {
  const blockH = measureDoneListHeight(doc, rows, overflowCount) - 3.5;
  doc.setFillColor(...SURFACE_SUBTLE);
  doc.setDrawColor(...BORDER_SUBTLE);
  doc.setLineWidth(0.2);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, blockH, 1.4, 1.4, 'FD');

  doc.setFillColor(...SUCCESS_COLOR);
  doc.rect(MARGIN_X + 2.4, y + 2.6, 0.9, blockH - 5.2, 'F');

  let curY = y + 5.1;
  doc.setFont(PDF_FONT_MAIN, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...SUCCESS_COLOR);
  doc.text(`Sudah Selesai (${doneCount})`, MARGIN_X + 5.5, curY);

  if (rows.length === 0) {
    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setTextColor(...INK_MUTED);
    doc.text(EMPTY_PDF_VALUE, MARGIN_X + 36, curY);
    return y + blockH + 3.5;
  }

  curY += 4.1;
  for (const row of rows) {
    doc.setFillColor(...SUCCESS_COLOR);
    doc.circle(MARGIN_X + 6.4, curY - 1.1, 0.7, 'F');

    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...INK);
    const fullLine = sanitizePdfText(`${row.title}  -  ${row.meta}`);
    const lines = doc.splitTextToSize(fullLine, CONTENT_W - 11) as string[];
    doc.text(lines, MARGIN_X + 8.8, curY, { lineHeightFactor: 1.25 });
    curY += lines.length * 3.6 + 1.1;
  }

  if (overflowCount > 0) {
    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...INK_MUTED);
    doc.text(`+${overflowCount} item selesai lainnya.`, MARGIN_X + 8.8, curY + 0.3);
  }

  return y + blockH + 3.5;
}

function measureKuaColumnHeight(
  doc: jsPDF,
  items: PdfKuaHighlightItem[],
  overflowCount: number,
  colW: number
): number {
  let h = 9;
  if (items.length === 0) return h + 6;
  doc.setFont(PDF_FONT_MAIN, 'normal');
  doc.setFontSize(7.3);
  for (const item of items) {
    const text = `${item.tag}: ${item.label}`;
    const lines = doc.splitTextToSize(sanitizePdfText(text), colW - 9) as string[];
    h += lines.length * 3.45 + 1.4;
  }
  if (overflowCount > 0) h += 4.2;
  return h + 2.5;
}

function drawKuaStatusColumn(
  doc: jsPDF,
  x: number,
  y: number,
  colW: number,
  colH: number,
  title: string,
  accentColor: RgbTuple,
  items: PdfKuaHighlightItem[],
  overflowCount: number,
  emptyLabel: string
): void {
  doc.setFillColor(...SURFACE_SUBTLE);
  doc.setDrawColor(...BORDER_SUBTLE);
  doc.setLineWidth(0.22);
  doc.roundedRect(x, y, colW, colH, 1.4, 1.4, 'FD');

  doc.setFillColor(...accentColor);
  doc.rect(x + 3, y + 2.4, 14, 0.85, 'F');

  doc.setFont(PDF_FONT_MAIN, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...accentColor);
  doc.text(sanitizePdfText(title), x + 3, y + 6.8);

  let curY = y + 11;
  if (items.length === 0) {
    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...INK_MUTED);
    doc.text(sanitizePdfText(emptyLabel), x + 3, curY);
    return;
  }

  for (const item of items) {
    doc.setFillColor(...accentColor);
    doc.circle(x + 4.1, curY - 1.0, 0.65, 'F');

    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...INK);
    const lines = doc.splitTextToSize(
      sanitizePdfText(`${item.tag}: ${item.label}`),
      colW - 9
    ) as string[];
    doc.text(lines, x + 6.3, curY, { lineHeightFactor: 1.24 });
    curY += lines.length * 3.45 + 1.4;
  }

  if (overflowCount > 0) {
    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...INK_MUTED);
    doc.text(`+${overflowCount} item lainnya`, x + 6.3, curY + 0.3);
  }
}

/**
 * Generates an A4 vector PDF summary using the active light-paper accent palette.
 */
export function buildWeddingPdfDocument(
  state: PlannerState,
  accent: AccentId,
  exportedAt: Date = new Date()
): GeneratedWeddingPdf {
  const data = buildWeddingPdfReportData(state, accent, exportedAt);
  const { theme } = data;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  registerPdfFonts(doc);

  doc.setProperties({
    title: `Ringkasan Pernikahan - ${data.header.coupleName}`,
    subject: 'Ringkasan Persiapan Pernikahan WeddingPlanner',
    creator: 'WeddingPlanner',
  });

  let y = MARGIN_TOP;

  const paintLightPage = (): void => {
    doc.setFillColor(...WHITE);
    doc.rect(0, 0, PAGE_W, PAGE_H, 'F');
  };

  const ensureSpace = (requiredHeight: number): void => {
    if (y + requiredHeight > PAGE_BOTTOM_Y) {
      doc.addPage();
      paintLightPage();
      y = MARGIN_TOP;
    }
  };

  const drawSectionHeading = (
    sectionNumber: string,
    title: string,
    subtitle: string,
    minFollowingHeight = 24
  ): void => {
    ensureSpace(13 + minFollowingHeight);

    doc.setFont(PDF_FONT_MONO, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...theme.primary);
    doc.text(sectionNumber, MARGIN_X, y + 4.3);

    doc.setFont(PDF_FONT_SERIF, 'bold');
    doc.setFontSize(13.2);
    doc.setTextColor(...INK);
    doc.text(sanitizePdfText(title), MARGIN_X + 7.5, y + 4.5);

    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...INK_MUTED);
    doc.text(sanitizePdfText(subtitle), MARGIN_X, y + 8.7);

    doc.setDrawColor(...theme.primary);
    doc.setLineWidth(0.55);
    doc.line(MARGIN_X, y + 10.6, MARGIN_X + 26, y + 10.6);
    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X + 26, y + 10.6, MARGIN_X + CONTENT_W, y + 10.6);

    y += 14.2;
  };

  const drawSubHeading = (
    title: string,
    rightMeta: string,
    minFollowingHeight = 18
  ): void => {
    ensureSpace(6.8 + minFollowingHeight);

    doc.setFont(PDF_FONT_SERIF, 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...theme.primary);
    doc.text(sanitizePdfText(title), MARGIN_X, y + 3.6);

    if (rightMeta) {
      doc.setFont(PDF_FONT_MAIN, 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...INK_MUTED);
      doc.text(sanitizePdfText(rightMeta), MARGIN_X + CONTENT_W, y + 3.6, { align: 'right' });
    }

    y += 5.9;
  };

  paintLightPage();

  doc.setFillColor(...theme.primary);
  doc.rect(MARGIN_X, y, CONTENT_W, 1.3, 'F');
  y += 5.4;

  doc.setFont(PDF_FONT_MAIN, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...theme.primary);
  doc.text('WEDDINGPLANNER  |  RINGKASAN PERSIAPAN PERNIKAHAN', MARGIN_X, y);

  doc.setFont(PDF_FONT_MAIN, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...INK_MUTED);
  doc.text(`Dibuat: ${data.header.exportedAtLabel}`, MARGIN_X + CONTENT_W, y, { align: 'right' });
  y += 8.4;

  doc.setFont(PDF_FONT_SERIF, 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...INK);
  const coupleLines = doc.splitTextToSize(data.header.coupleName, CONTENT_W) as string[];
  doc.text(coupleLines, MARGIN_X, y);
  y += coupleLines.length * 7.8 + 1.2;

  doc.setFont(PDF_FONT_MAIN, 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...INK_MUTED);
  doc.text(`Tanggal Pernikahan: ${data.header.weddingDateLabel}`, MARGIN_X, y);
  y += 5.6;

  const coverGap = 4;
  const coverCardW = (CONTENT_W - coverGap) / 2;
  const coverCardH = 21.5;

  doc.setFillColor(...theme.softTint);
  doc.setDrawColor(...theme.primary);
  doc.setLineWidth(0.45);
  doc.roundedRect(MARGIN_X, y, coverCardW, coverCardH, 1.8, 1.8, 'FD');

  doc.setFont(PDF_FONT_MAIN, 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(...theme.onSoft);
  doc.text('SISA HARI', MARGIN_X + 5, y + 5.8);

  if (data.header.daysRemainingNumber === EMPTY_PDF_VALUE) {
    doc.setFont(PDF_FONT_MAIN, 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(...theme.primary);
    doc.text(EMPTY_PDF_VALUE, MARGIN_X + 5, y + 13.5);
  } else {
    doc.setFont(PDF_FONT_MONO, 'bold');
    doc.setFontSize(16);
    doc.setTextColor(...theme.primary);
    const numText = data.header.daysRemainingNumber;
    doc.text(numText, MARGIN_X + 5, y + 13.6);
    const numW = doc.getTextWidth(numText);

    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(...theme.onSoft);
    doc.text(data.header.daysRemainingCaption, MARGIN_X + 7 + numW, y + 13.4);
  }

  doc.setFont(PDF_FONT_MAIN, 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(...INK_MUTED);
  doc.text(
    data.header.weddingDateLabel === EMPTY_PDF_VALUE
      ? 'Atur tanggal acara di profil untuk menghitung mundur'
      : `Target acara: ${data.header.weddingDateLabel}`,
    MARGIN_X + 5,
    y + 18.4
  );

  const rightCardX = MARGIN_X + coverCardW + coverGap;
  doc.setFillColor(...SURFACE_SUBTLE);
  doc.setDrawColor(...BORDER_COLOR);
  doc.setLineWidth(0.25);
  doc.roundedRect(rightCardX, y, coverCardW, coverCardH, 1.8, 1.8, 'FD');

  doc.setFont(PDF_FONT_MAIN, 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(...INK_MUTED);
  doc.text('PROGRES TOTAL', rightCardX + 5, y + 5.8);

  doc.setFont(PDF_FONT_MONO, 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...INK);
  doc.text(`${data.header.overallPercent}%`, rightCardX + 5, y + 13.4);

  doc.setFont(PDF_FONT_MONO, 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...INK_MUTED);
  doc.text(
    `${data.header.completedUnits}/${data.header.totalUnits} selesai`,
    rightCardX + coverCardW - 5,
    y + 13.2,
    { align: 'right' }
  );

  drawProgressBar(
    doc,
    rightCardX + 5,
    y + 16.2,
    coverCardW - 10,
    2.3,
    data.header.overallPercent,
    theme.primary
  );

  y += coverCardH + 7.5;

  drawSectionHeading(
    '01',
    'Ringkasan Keuangan',
    'Target anggaran, total biaya, pelunasan, status tiap kategori, dan jatuh tempo pembayaran terdekat.',
    42
  );

  const kpiGap = 3;
  const kpiW = (CONTENT_W - kpiGap * 3) / 4;
  const kpiH = 17;
  const financeCards = [
    {
      label: 'Target Anggaran',
      value: data.finance.targetLabel,
      isNumericValue: data.finance.hasTarget,
      sub: data.finance.hasTarget
        ? `${data.finance.isOverBudget ? 'Melebihi' : 'Sisa'} ${data.finance.sisaAnggaranLabel}`
        : 'Target belum diatur',
      valueColor: INK,
      subColor: data.finance.isOverBudget ? DANGER_COLOR : INK_MUTED,
    },
    {
      label: 'Total Biaya',
      value: data.finance.realisasiLabel,
      isNumericValue: true,
      sub: `Perkiraan ${data.finance.perkiraanLabel}`,
      valueColor: INK,
      subColor: INK_MUTED,
    },
    {
      label: 'Sudah Dibayar',
      value: data.finance.sudahDibayarLabel,
      isNumericValue: true,
      sub: `${data.finance.paidPercent}% dari total biaya`,
      valueColor: SUCCESS_COLOR,
      subColor: INK_MUTED,
    },
    {
      label: 'Sisa Pembayaran',
      value: data.finance.sisaPembayaranLabel,
      isNumericValue: true,
      sub: `${data.finance.doneItemsCount}/${data.finance.totalItemsCount} rincian selesai`,
      valueColor: data.finance.sisaPembayaranLabel === 'Rp0' ? SUCCESS_COLOR : theme.primary,
      subColor: INK_MUTED,
    },
  ];

  financeCards.forEach((card, idx) => {
    const cx = MARGIN_X + idx * (kpiW + kpiGap);
    doc.setFillColor(...SURFACE_SUBTLE);
    doc.setDrawColor(...BORDER_SUBTLE);
    doc.setLineWidth(0.25);
    doc.roundedRect(cx, y, kpiW, kpiH, 1.4, 1.4, 'FD');

    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...INK_MUTED);
    doc.text(card.label, cx + 3.2, y + 4.9);

    doc.setFont(card.isNumericValue ? PDF_FONT_MONO : PDF_FONT_MAIN, 'bold');
    doc.setFontSize(card.isNumericValue ? 9.1 : 9.4);
    doc.setTextColor(...card.valueColor);
    doc.text(card.value, cx + 3.2, y + 10.6);

    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(6.7);
    doc.setTextColor(...card.subColor);
    doc.text(card.sub, cx + 3.2, y + 14.6);
  });

  y += kpiH + 3.8;

  const barGap = 6;
  const halfBarW = (CONTENT_W - barGap) / 2;

  doc.setFont(PDF_FONT_MAIN, 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(...INK_MUTED);
  doc.text('Serapan terhadap Target', MARGIN_X, y + 2.8);

  doc.setFont(data.finance.hasTarget ? PDF_FONT_MONO : PDF_FONT_MAIN, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...(data.finance.isOverBudget ? DANGER_COLOR : INK));
  doc.text(
    data.finance.hasTarget ? `${data.finance.budgetUsagePercent}%` : EMPTY_PDF_VALUE,
    MARGIN_X + halfBarW,
    y + 2.8,
    { align: 'right' }
  );
  drawProgressBar(
    doc,
    MARGIN_X,
    y + 4.3,
    halfBarW,
    2.1,
    data.finance.hasTarget ? data.finance.budgetUsagePercent : 0,
    data.finance.isOverBudget ? DANGER_COLOR : theme.primary
  );

  const rightBarX = MARGIN_X + halfBarW + barGap;
  doc.setFont(PDF_FONT_MAIN, 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(...INK_MUTED);
  doc.text('Progres Pelunasan', rightBarX, y + 2.8);

  doc.setFont(PDF_FONT_MONO, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...SUCCESS_COLOR);
  doc.text(`${data.finance.paidPercent}%`, rightBarX + halfBarW, y + 2.8, { align: 'right' });
  drawProgressBar(doc, rightBarX, y + 4.3, halfBarW, 2.1, data.finance.paidPercent, SUCCESS_COLOR);

  y += 10.5;

  drawSubHeading(
    'Ringkasan per Kategori',
    `Selesai: ${data.finance.categoriesDoneCount}  |  Belum: ${data.finance.categoriesPendingCount}  |  Kosong: ${data.finance.categoriesEmptyCount}`,
    24
  );

  if (data.finance.categoryRows.length === 0) {
    y = drawEmptyNotice(doc, y, EMPTY_PDF_VALUE);
  } else {
    autoTable(doc, {
      startY: y,
      theme: 'plain',
      margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: 20 },
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      head: [['Kategori', 'Status', 'Rincian', 'Perkiraan', 'Total Biaya', 'Dibayar', 'Sisa Bayar', 'Porsi']],
      body: [
        ...data.finance.categoryRows.map((cat) => [
          `${cat.order}. ${cat.label}`,
          cat.statusLabel,
          `${cat.doneCount}/${cat.totalCount}`,
          cat.perkiraanLabel,
          cat.realisasiLabel,
          cat.dibayarLabel,
          cat.sisaLabel,
          `${cat.sharePercent}%`,
        ]),
        [
          'TOTAL',
          `${data.finance.categoriesDoneCount}/${data.finance.categoryRows.length}`,
          `${data.finance.doneItemsCount}/${data.finance.totalItemsCount}`,
          data.finance.perkiraanLabel,
          data.finance.realisasiLabel,
          data.finance.sudahDibayarLabel,
          data.finance.sisaPembayaranLabel,
          data.finance.realisasiLabel === 'Rp0' ? '0%' : '100%',
        ],
      ],
      styles: {
        font: PDF_FONT_MAIN,
        fontSize: 7.4,
        cellPadding: { top: 2.1, right: 2.0, bottom: 2.1, left: 2.0 },
        textColor: INK,
        lineColor: BORDER_SUBTLE,
        lineWidth: { bottom: 0.2 },
      },
      headStyles: {
        font: PDF_FONT_MAIN,
        fontStyle: 'bold',
        fontSize: 7.2,
        fillColor: theme.softTint,
        textColor: theme.primary,
        lineColor: BORDER_COLOR,
        lineWidth: { top: 0.25, bottom: 0.35 },
      },
      alternateRowStyles: {
        fillColor: [252, 251, 251],
      },
      columnStyles: {
        0: { cellWidth: 36 },
        1: { cellWidth: 15, halign: 'center' },
        2: { cellWidth: 13, halign: 'center', font: PDF_FONT_MONO, fontSize: 7.2 },
        3: { cellWidth: 25.5, halign: 'right', font: PDF_FONT_MONO, fontSize: 7.2 },
        4: { cellWidth: 25.5, halign: 'right', font: PDF_FONT_MONO, fontSize: 7.2 },
        5: { cellWidth: 25.5, halign: 'right', font: PDF_FONT_MONO, fontSize: 7.2 },
        6: { cellWidth: 24.5, halign: 'right', font: PDF_FONT_MONO, fontSize: 7.2 },
        7: { cellWidth: 13, halign: 'right', font: PDF_FONT_MONO, fontSize: 7.2 },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'head') {
          if (hookData.column.index === 1 || hookData.column.index === 2) {
            hookData.cell.styles.halign = 'center';
          } else if (hookData.column.index >= 3) {
            hookData.cell.styles.halign = 'right';
          }
          return;
        }
        if (hookData.section === 'body') {
          const isTotalRow = hookData.row.index === data.finance.categoryRows.length;
          if (isTotalRow) {
            hookData.cell.styles.fillColor = theme.softTint;
            hookData.cell.styles.fontStyle = 'bold';
            hookData.cell.styles.textColor = INK;
            hookData.cell.styles.lineColor = BORDER_COLOR;
            hookData.cell.styles.lineWidth = { top: 0.35, bottom: 0.35 };
            if (hookData.column.index === 1) {
              hookData.cell.styles.font = PDF_FONT_MONO;
            }
          } else if (hookData.column.index === 1) {
            const cat = data.finance.categoryRows[hookData.row.index];
            if (cat) {
              hookData.cell.styles.textColor = statusColorFor(cat.statusLabel);
              hookData.cell.styles.fontStyle = cat.statusLabel === 'Kosong' ? 'normal' : 'bold';
            }
          }
        }
      },
    });
    y = getLastTableY(doc, y) + 5.5;
  }

  drawSubHeading(
    'Jatuh Tempo Pembayaran Terdekat',
    data.finance.upcomingPayments.length > 0
      ? 'Diurutkan dari jatuh tempo paling dekat / terlewat'
      : '',
    20
  );

  if (data.finance.upcomingPayments.length === 0) {
    y = drawEmptyNotice(doc, y, EMPTY_PDF_VALUE);
  } else {
    autoTable(doc, {
      startY: y,
      theme: 'plain',
      margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: 20 },
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      head: [['Rincian Biaya', 'Kategori', 'Jatuh Tempo', 'Sisa Bayar', 'Status']],
      body: data.finance.upcomingPayments.map((p) => [
        p.name,
        p.categoryLabel,
        p.deadlineLabel,
        p.remainingLabel,
        p.statusLabel,
      ]),
      styles: {
        font: PDF_FONT_MAIN,
        fontSize: 7.5,
        cellPadding: { top: 2.0, right: 2.2, bottom: 2.0, left: 2.2 },
        textColor: INK,
        lineColor: BORDER_SUBTLE,
        lineWidth: { bottom: 0.2 },
      },
      headStyles: {
        font: PDF_FONT_MAIN,
        fontStyle: 'bold',
        fontSize: 7.2,
        fillColor: theme.softTint,
        textColor: theme.primary,
        lineColor: BORDER_COLOR,
        lineWidth: { top: 0.25, bottom: 0.35 },
      },
      columnStyles: {
        0: { cellWidth: 50 },
        1: { cellWidth: 36 },
        2: { cellWidth: 28, font: PDF_FONT_MONO, fontSize: 7.2 },
        3: { cellWidth: 32, halign: 'right', font: PDF_FONT_MONO, fontStyle: 'bold', fontSize: 7.4 },
        4: { cellWidth: 32 },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'head' && hookData.column.index === 3) {
          hookData.cell.styles.halign = 'right';
          return;
        }
        if (hookData.section === 'body') {
          const payment = data.finance.upcomingPayments[hookData.row.index];
          if (payment?.isOverdue && (hookData.column.index === 2 || hookData.column.index === 4)) {
            hookData.cell.styles.textColor = DANGER_COLOR;
            hookData.cell.styles.fontStyle = 'bold';
          }
        }
      },
    });
    y = getLastTableY(doc, y) + 2;
    if (data.finance.upcomingPaymentsOverflowCount > 0) {
      doc.setFont(PDF_FONT_MAIN, 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...INK_MUTED);
      doc.text(
        `+${data.finance.upcomingPaymentsOverflowCount} tagihan belum lunas lainnya.`,
        MARGIN_X,
        y + 2.5
      );
      y += 5.2;
    } else {
      y += 3.2;
    }
  }

  drawSectionHeading(
    '02',
    'Status Persiapan',
    'Rincian yang sudah dan belum selesai pada Daftar Tugas, Jadwal Persiapan, dan Administrasi KUA.',
    60
  );

  const prepGap = 3.5;
  const prepCardW = (CONTENT_W - prepGap * 2) / 3;
  const prepCardH = 21;
  const prepCards = [
    {
      title: 'Daftar Tugas',
      percent: data.preparation.checklist.percent,
      doneCount: data.preparation.checklist.doneCount,
      pendingCount: data.preparation.checklist.pendingCount,
      sub:
        data.preparation.checklist.totalCount > 0
          ? `Total ${data.preparation.checklist.totalCount} tugas`
          : EMPTY_PDF_VALUE,
    },
    {
      title: 'Jadwal Persiapan',
      percent: data.preparation.timeline.percent,
      doneCount: data.preparation.timeline.doneCount,
      pendingCount: data.preparation.timeline.pendingCount,
      sub:
        data.preparation.timeline.totalCount > 0
          ? `Total ${data.preparation.timeline.totalCount} agenda`
          : EMPTY_PDF_VALUE,
    },
    {
      title: 'Administrasi KUA',
      percent: data.preparation.kua.overallPercent,
      doneCount: data.preparation.kua.doneCount,
      pendingCount: data.preparation.kua.pendingCount,
      sub: `Biaya ${data.preparation.kua.combinedCostLabel}`,
    },
  ];

  prepCards.forEach((card, idx) => {
    const cx = MARGIN_X + idx * (prepCardW + prepGap);
    doc.setFillColor(...SURFACE_SUBTLE);
    doc.setDrawColor(...BORDER_SUBTLE);
    doc.setLineWidth(0.25);
    doc.roundedRect(cx, y, prepCardW, prepCardH, 1.4, 1.4, 'FD');

    doc.setFont(PDF_FONT_MAIN, 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...INK);
    doc.text(card.title, cx + 3.2, y + 5.3);

    doc.setFont(PDF_FONT_MONO, 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...theme.primary);
    doc.text(`${card.percent}%`, cx + prepCardW - 3.2, y + 5.6, { align: 'right' });

    drawProgressBar(doc, cx + 3.2, y + 8.3, prepCardW - 6.4, 2, card.percent, theme.primary);

    doc.setFont(PDF_FONT_MAIN, 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(...SUCCESS_COLOR);
    const doneLabel = `Selesai: ${card.doneCount}`;
    doc.text(doneLabel, cx + 3.2, y + 14.3);

    doc.setTextColor(...(card.pendingCount > 0 ? WARNING_COLOR : INK_MUTED));
    doc.text(`Belum: ${card.pendingCount}`, cx + prepCardW - 3.2, y + 14.3, { align: 'right' });

    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(...INK_MUTED);
    doc.text(card.sub, cx + 3.2, y + 18.3);
  });

  y += prepCardH + 6;

  drawSubHeading(
    'Daftar Tugas (Checklist)',
    `Sudah selesai: ${data.preparation.checklist.doneCount}  |  Belum selesai: ${data.preparation.checklist.pendingCount}`,
    22
  );

  if (data.preparation.checklist.totalCount === 0) {
    y = drawEmptyNotice(doc, y, EMPTY_PDF_VALUE);
  } else {
    if (data.preparation.checklist.pendingRows.length > 0) {
      autoTable(doc, {
        startY: y,
        theme: 'plain',
        margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: 20 },
        rowPageBreak: 'avoid',
        showHead: 'everyPage',
        head: [['Belum Selesai (Prioritas Batas Waktu)', 'Kategori & PJ', 'Batas Waktu', 'Status']],
        body: data.preparation.checklist.pendingRows.map((row) => [
          row.title,
          row.meta,
          row.dateLabel,
          row.statusLabel,
        ]),
        styles: {
          font: PDF_FONT_MAIN,
          fontSize: 7.5,
          cellPadding: { top: 1.9, right: 2.2, bottom: 1.9, left: 2.2 },
          textColor: INK,
          lineColor: BORDER_SUBTLE,
          lineWidth: { bottom: 0.2 },
        },
        headStyles: {
          font: PDF_FONT_MAIN,
          fontStyle: 'bold',
          fontSize: 7.2,
          fillColor: theme.softTint,
          textColor: theme.primary,
          lineColor: BORDER_COLOR,
          lineWidth: { top: 0.25, bottom: 0.35 },
        },
        columnStyles: {
          0: { cellWidth: 74 },
          1: { cellWidth: 48 },
          2: { cellWidth: 28, font: PDF_FONT_MONO, fontSize: 7.2 },
          3: { cellWidth: 28 },
        },
        didParseCell: (hookData) => {
          if (hookData.section === 'body') {
            const row = data.preparation.checklist.pendingRows[hookData.row.index];
            if (row?.isOverdue && (hookData.column.index === 2 || hookData.column.index === 3)) {
              hookData.cell.styles.textColor = DANGER_COLOR;
              hookData.cell.styles.fontStyle = 'bold';
            } else if (hookData.column.index === 3) {
              hookData.cell.styles.textColor = WARNING_COLOR;
            }
          }
        },
      });
      y = getLastTableY(doc, y) + 2.2;
      if (data.preparation.checklist.pendingOverflowCount > 0) {
        doc.setFont(PDF_FONT_MAIN, 'normal');
        doc.setFontSize(7.1);
        doc.setTextColor(...INK_MUTED);
        doc.text(
          `+${data.preparation.checklist.pendingOverflowCount} tugas belum selesai lainnya.`,
          MARGIN_X,
          y + 2.2
        );
        y += 4.5;
      }
    } else {
      y = drawEmptyNotice(doc, y, 'Seluruh tugas pada checklist sudah selesai.');
    }

    const doneTaskH = measureDoneListHeight(
      doc,
      data.preparation.checklist.completedRows,
      data.preparation.checklist.completedOverflowCount
    );
    ensureSpace(doneTaskH);
    y = drawDoneList(
      doc,
      y,
      data.preparation.checklist.doneCount,
      data.preparation.checklist.completedRows,
      data.preparation.checklist.completedOverflowCount
    );
  }

  drawSubHeading(
    'Jadwal Persiapan',
    `Sudah selesai: ${data.preparation.timeline.doneCount}  |  Belum selesai: ${data.preparation.timeline.pendingCount}`,
    22
  );

  if (data.preparation.timeline.totalCount === 0) {
    y = drawEmptyNotice(doc, y, EMPTY_PDF_VALUE);
  } else {
    if (data.preparation.timeline.pendingRows.length > 0) {
      autoTable(doc, {
        startY: y,
        theme: 'plain',
        margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: 20 },
        rowPageBreak: 'avoid',
        showHead: 'everyPage',
        head: [['Agenda Belum Selesai', 'Tahap & PJ', 'Tanggal', 'Status']],
        body: data.preparation.timeline.pendingRows.map((row) => [
          row.title,
          row.meta,
          row.dateLabel,
          row.statusLabel,
        ]),
        styles: {
          font: PDF_FONT_MAIN,
          fontSize: 7.5,
          cellPadding: { top: 1.9, right: 2.2, bottom: 1.9, left: 2.2 },
          textColor: INK,
          lineColor: BORDER_SUBTLE,
          lineWidth: { bottom: 0.2 },
        },
        headStyles: {
          font: PDF_FONT_MAIN,
          fontStyle: 'bold',
          fontSize: 7.2,
          fillColor: theme.softTint,
          textColor: theme.primary,
          lineColor: BORDER_COLOR,
          lineWidth: { top: 0.25, bottom: 0.35 },
        },
        columnStyles: {
          0: { cellWidth: 74 },
          1: { cellWidth: 48 },
          2: { cellWidth: 28, font: PDF_FONT_MONO, fontSize: 7.2 },
          3: { cellWidth: 28 },
        },
        didParseCell: (hookData) => {
          if (hookData.section === 'body') {
            const row = data.preparation.timeline.pendingRows[hookData.row.index];
            if (row?.isOverdue && (hookData.column.index === 2 || hookData.column.index === 3)) {
              hookData.cell.styles.textColor = DANGER_COLOR;
              hookData.cell.styles.fontStyle = 'bold';
            } else if (hookData.column.index === 3) {
              hookData.cell.styles.textColor = WARNING_COLOR;
            }
          }
        },
      });
      y = getLastTableY(doc, y) + 2.2;
      if (data.preparation.timeline.pendingOverflowCount > 0) {
        doc.setFont(PDF_FONT_MAIN, 'normal');
        doc.setFontSize(7.1);
        doc.setTextColor(...INK_MUTED);
        doc.text(
          `+${data.preparation.timeline.pendingOverflowCount} agenda jadwal persiapan belum selesai lainnya.`,
          MARGIN_X,
          y + 2.2
        );
        y += 4.5;
      }
    } else {
      y = drawEmptyNotice(doc, y, 'Seluruh agenda jadwal persiapan sudah selesai.');
    }

    const doneEventH = measureDoneListHeight(
      doc,
      data.preparation.timeline.completedRows,
      data.preparation.timeline.completedOverflowCount
    );
    ensureSpace(doneEventH);
    y = drawDoneList(
      doc,
      y,
      data.preparation.timeline.doneCount,
      data.preparation.timeline.completedRows,
      data.preparation.timeline.completedOverflowCount
    );
  }

  const kuaColGap = 3.5;
  const kuaColW = (CONTENT_W - kuaColGap) / 2;
  const pendingColH = measureKuaColumnHeight(
    doc,
    data.preparation.kua.pendingItems,
    data.preparation.kua.pendingOverflowCount,
    kuaColW
  );
  const doneColH = measureKuaColumnHeight(
    doc,
    data.preparation.kua.completedItems,
    data.preparation.kua.completedOverflowCount,
    kuaColW
  );
  const kuaColsH = Math.max(pendingColH, doneColH);

  drawSubHeading(
    'Administrasi KUA',
    `Kelengkapan ${data.preparation.kua.overallPercent}%  |  Biaya tercatat ${data.preparation.kua.combinedCostLabel}`,
    16 + kuaColsH
  );

  const kuaStatGap = 2.5;
  const kuaStatW = (CONTENT_W - kuaStatGap * 3) / 4;
  const kuaStatH = 12;
  const kuaMetrics = [
    { label: 'Berkas Pihak Wanita', value: `${data.preparation.kua.cpwDone}/${data.preparation.kua.cpwTotal}` },
    { label: 'Berkas Pihak Pria', value: `${data.preparation.kua.cppDone}/${data.preparation.kua.cppTotal}` },
    {
      label: 'Alur Pendaftaran',
      value: `${data.preparation.kua.workflowDone}/${data.preparation.kua.workflowTotal}`,
    },
    { label: 'Biaya Tercatat', value: data.preparation.kua.combinedCostLabel },
  ];

  kuaMetrics.forEach((m, idx) => {
    const mx = MARGIN_X + idx * (kuaStatW + kuaStatGap);
    doc.setFillColor(...theme.softTint);
    doc.setDrawColor(...BORDER_SUBTLE);
    doc.setLineWidth(0.2);
    doc.roundedRect(mx, y, kuaStatW, kuaStatH, 1.2, 1.2, 'FD');

    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(...INK_MUTED);
    doc.text(m.label, mx + 2.8, y + 4.3);

    doc.setFont(PDF_FONT_MONO, 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...INK);
    doc.text(m.value, mx + 2.8, y + 9.4);
  });

  y += kuaStatH + 2.8;

  drawKuaStatusColumn(
    doc,
    MARGIN_X,
    y,
    kuaColW,
    kuaColsH,
    `Belum Selesai (${data.preparation.kua.pendingCount})`,
    WARNING_COLOR,
    data.preparation.kua.pendingItems,
    data.preparation.kua.pendingOverflowCount,
    'Seluruh berkas dan tahapan KUA sudah selesai.'
  );

  drawKuaStatusColumn(
    doc,
    MARGIN_X + kuaColW + kuaColGap,
    y,
    kuaColW,
    kuaColsH,
    `Sudah Selesai (${data.preparation.kua.doneCount})`,
    SUCCESS_COLOR,
    data.preparation.kua.completedItems,
    data.preparation.kua.completedOverflowCount,
    EMPTY_PDF_VALUE
  );

  y += kuaColsH + 6.5;

  drawSectionHeading(
    '03',
    'Ringkasan Tamu',
    'Rekapitulasi undangan dan estimasi kebutuhan kursi (tanpa daftar nama satu per satu).',
    data.guests.hasGuests ? 88 : 66
  );

  if (!data.guests.hasGuests) {
    y = drawEmptyNotice(doc, y, EMPTY_PDF_VALUE);
  } else {
    const guestGap = 3;
    const guestW = (CONTENT_W - guestGap * 3) / 4;
    const guestH = 16;
    const guestCards = [
      { label: 'Total Undangan', value: `${data.guests.totalInvitations}`, unit: 'undangan', color: INK },
      { label: 'Terkirim', value: `${data.guests.sentCount}`, unit: 'undangan', color: SUCCESS_COLOR },
      {
        label: 'Belum Terkirim',
        value: `${data.guests.unsentCount}`,
        unit: 'undangan',
        color: data.guests.unsentCount > 0 ? WARNING_COLOR : INK_MUTED,
      },
      { label: 'Kebutuhan Kursi', value: `${data.guests.seatsNeeded}`, unit: 'kursi', color: theme.primary },
    ];

    guestCards.forEach((card, idx) => {
      const cx = MARGIN_X + idx * (guestW + guestGap);
      doc.setFillColor(...SURFACE_SUBTLE);
      doc.setDrawColor(...BORDER_SUBTLE);
      doc.setLineWidth(0.25);
      doc.roundedRect(cx, y, guestW, guestH, 1.4, 1.4, 'FD');

      doc.setFont(PDF_FONT_MAIN, 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(...INK_MUTED);
      doc.text(card.label, cx + 3.2, y + 5);

      doc.setFont(PDF_FONT_MONO, 'bold');
      doc.setFontSize(12.5);
      doc.setTextColor(...card.color);
      doc.text(card.value, cx + 3.2, y + 12.1);

      const numW = doc.getTextWidth(card.value);
      doc.setFont(PDF_FONT_MAIN, 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(...INK_MUTED);
      doc.text(card.unit, cx + 4.8 + numW, y + 12);
    });

    y += guestH + 3.5;

    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...INK_MUTED);
    doc.text('Distribusi Undangan', MARGIN_X, y + 2.8);

    doc.setFont(PDF_FONT_MONO, 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...theme.primary);
    doc.text(`${data.guests.sentPercent}% terkirim`, MARGIN_X + CONTENT_W, y + 2.8, {
      align: 'right',
    });

    drawProgressBar(doc, MARGIN_X, y + 4.4, CONTENT_W, 2.2, data.guests.sentPercent, theme.primary);
    y += 9.5;

    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...INK_MUTED);
    doc.text(
      `Jenis Undangan: Cetak ${data.guests.printedCount}  |  Digital ${data.guests.digitalCount}`,
      MARGIN_X,
      y
    );
    doc.text(
      `Alokasi Kursi: Pihak Wanita ${data.guests.cpwSeats} kursi  |  Pihak Pria ${data.guests.cppSeats} kursi`,
      MARGIN_X + CONTENT_W,
      y,
      { align: 'right' }
    );
    y += 6.5;
  }

  drawSectionHeading(
    '04',
    'Ringkasan Lainnya',
    'Status penyelesaian dan ringkasan biaya untuk Vendor, Seserahan, dan Mahar.',
    40
  );

  const othersRows = [
    {
      name: 'Vendor',
      status: data.others.vendor.hasData
        ? `Deal: ${data.others.vendor.dealCount}  |  Belum/Proses: ${data.others.vendor.pendingCount}${
            data.others.vendor.cancelledCount > 0
              ? `  |  Batal: ${data.others.vendor.cancelledCount}`
              : ''
          }`
        : EMPTY_PDF_VALUE,
      percent: data.others.vendor.percent,
      hasData: data.others.vendor.hasData,
      isComplete: data.others.vendor.hasData && data.others.vendor.pendingCount === 0,
      costLines: data.others.vendor.hasData
        ? `Kesepakatan ${data.others.vendor.totalAgreedLabel}\nDP ${data.others.vendor.totalDepositLabel}  |  Sisa ${data.others.vendor.totalRemainingLabel}`
        : EMPTY_PDF_VALUE,
    },
    {
      name: 'Seserahan',
      status: data.others.seserahan.hasData
        ? `Sudah: ${data.others.seserahan.doneCount}  |  Belum: ${data.others.seserahan.pendingCount}  (Total ${data.others.seserahan.totalCount})`
        : EMPTY_PDF_VALUE,
      percent: data.others.seserahan.percent,
      hasData: data.others.seserahan.hasData,
      isComplete: data.others.seserahan.hasData && data.others.seserahan.pendingCount === 0,
      costLines: data.others.seserahan.hasData
        ? `Target ${data.others.seserahan.targetLabel}\nTotal Biaya ${data.others.seserahan.realisasiLabel}`
        : EMPTY_PDF_VALUE,
    },
    {
      name: 'Mahar',
      status: data.others.mahar.hasData
        ? `Sudah siap: ${data.others.mahar.doneCount}  |  Belum: ${data.others.mahar.pendingCount}  (Total ${data.others.mahar.totalCount})`
        : EMPTY_PDF_VALUE,
      percent: data.others.mahar.percent,
      hasData: data.others.mahar.hasData,
      isComplete: data.others.mahar.hasData && data.others.mahar.pendingCount === 0,
      costLines: data.others.mahar.hasData
        ? `Anggaran ${data.others.mahar.anggaranLabel}\nTotal Biaya ${data.others.mahar.realisasiLabel}`
        : EMPTY_PDF_VALUE,
    },
  ];

  autoTable(doc, {
    startY: y,
    theme: 'plain',
    margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: 20 },
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    head: [['Bagian', 'Status (Sudah / Belum)', 'Progres', 'Ringkasan Biaya']],
    body: othersRows.map((r) => [
      r.name,
      r.status,
      r.hasData ? `${r.percent}%` : EMPTY_PDF_VALUE,
      r.costLines,
    ]),
    styles: {
      font: PDF_FONT_MAIN,
      fontSize: 7.6,
      cellPadding: { top: 2.8, right: 2.4, bottom: 2.8, left: 2.4 },
      textColor: INK,
      lineColor: BORDER_SUBTLE,
      lineWidth: { bottom: 0.25 },
      valign: 'middle',
    },
    headStyles: {
      font: PDF_FONT_MAIN,
      fontStyle: 'bold',
      fontSize: 7.2,
      fillColor: theme.softTint,
      textColor: theme.primary,
      lineColor: BORDER_COLOR,
      lineWidth: { top: 0.25, bottom: 0.35 },
    },
    columnStyles: {
      0: { cellWidth: 25, fontStyle: 'bold' },
      1: { cellWidth: 52 },
      2: { cellWidth: 32, halign: 'right', font: PDF_FONT_MONO, fontStyle: 'bold', fontSize: 7.5 },
      3: { cellWidth: 69, font: PDF_FONT_MONO, fontSize: 7.2 },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body') {
        const row = othersRows[hookData.row.index];
        if (hookData.column.index === 2 && !row?.hasData) {
          hookData.cell.styles.font = PDF_FONT_MAIN;
          hookData.cell.styles.fontStyle = 'normal';
          hookData.cell.styles.halign = 'left';
          hookData.cell.styles.textColor = INK_MUTED;
        } else if (hookData.column.index === 3 && !row?.hasData) {
          hookData.cell.styles.font = PDF_FONT_MAIN;
          hookData.cell.styles.textColor = INK_MUTED;
        }
      }
    },
    didDrawCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index === 2) {
        const row = othersRows[hookData.row.index];
        if (row?.hasData) {
          const barX = hookData.cell.x + 2.4;
          const barW = Math.max(10, hookData.cell.width - 14.5);
          const barY = hookData.cell.y + hookData.cell.height / 2 - 1;
          drawProgressBar(
            doc,
            barX,
            barY,
            barW,
            2,
            row.percent,
            row.isComplete ? SUCCESS_COLOR : theme.primary
          );
        }
      }
    },
  });
  y = getLastTableY(doc, y) + 6;

  if (data.others.seserahan.hasData && data.others.seserahan.categoryRows.length > 0) {
    drawSubHeading(
      'Status Kategori Seserahan',
      `Selesai: ${data.others.seserahan.categoriesDoneCount}  |  Belum: ${data.others.seserahan.categoriesPendingCount}`,
      20
    );

    autoTable(doc, {
      startY: y,
      theme: 'plain',
      margin: { left: MARGIN_X, right: MARGIN_X, top: MARGIN_TOP, bottom: 20 },
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      head: [['Kategori Seserahan', 'Status', 'Item Selesai', 'Total Biaya']],
      body: data.others.seserahan.categoryRows.map((cat) => [
        `${cat.order}. ${cat.label}`,
        cat.statusLabel,
        `${cat.doneCount}/${cat.totalCount}`,
        cat.realisasiLabel,
      ]),
      styles: {
        font: PDF_FONT_MAIN,
        fontSize: 7.5,
        cellPadding: { top: 2.0, right: 2.3, bottom: 2.0, left: 2.3 },
        textColor: INK,
        lineColor: BORDER_SUBTLE,
        lineWidth: { bottom: 0.2 },
      },
      headStyles: {
        font: PDF_FONT_MAIN,
        fontStyle: 'bold',
        fontSize: 7.2,
        fillColor: theme.softTint,
        textColor: theme.primary,
        lineColor: BORDER_COLOR,
        lineWidth: { top: 0.25, bottom: 0.35 },
      },
      columnStyles: {
        0: { cellWidth: 88 },
        1: { cellWidth: 26, halign: 'center' },
        2: { cellWidth: 26, halign: 'center', font: PDF_FONT_MONO, fontSize: 7.3 },
        3: { cellWidth: 38, halign: 'right', font: PDF_FONT_MONO, fontSize: 7.3 },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'head') {
          if (hookData.column.index === 1 || hookData.column.index === 2) {
            hookData.cell.styles.halign = 'center';
          } else if (hookData.column.index === 3) {
            hookData.cell.styles.halign = 'right';
          }
          return;
        }
        if (hookData.section === 'body' && hookData.column.index === 1) {
          const cat = data.others.seserahan.categoryRows[hookData.row.index];
          if (cat) {
            hookData.cell.styles.textColor = statusColorFor(cat.statusLabel);
            hookData.cell.styles.fontStyle = cat.statusLabel === 'Kosong' ? 'normal' : 'bold';
          }
        }
      },
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    doc.setDrawColor(...BORDER_COLOR);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, FOOTER_RULE_Y, MARGIN_X + CONTENT_W, FOOTER_RULE_Y);

    doc.setFont(PDF_FONT_MAIN, 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...INK_MUTED);
    doc.text(
      `WeddingPlanner  |  Ringkasan Pernikahan (${data.header.coupleName})`,
      MARGIN_X,
      FOOTER_TEXT_Y
    );

    doc.setFont(PDF_FONT_MONO, 'normal');
    doc.setFontSize(7.4);
    doc.text(`Halaman ${page} dari ${totalPages}`, MARGIN_X + CONTENT_W, FOOTER_TEXT_Y, {
      align: 'right',
    });
  }

  return {
    doc,
    filename: data.header.filename,
    pageCount: totalPages,
    data,
  };
}

/**
 * Generates and downloads the PDF safely on desktop and mobile browsers (without window.open).
 */
export function downloadWeddingSummaryPdf(
  state: PlannerState,
  accent: AccentId,
  exportedAt: Date = new Date()
): GeneratedWeddingPdf {
  const result = buildWeddingPdfDocument(state, accent, exportedAt);
  const blob = result.doc.output('blob');
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = result.filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Delay revoking object URL so mobile Safari/Chrome complete the download cleanly
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);

  return result;
}
