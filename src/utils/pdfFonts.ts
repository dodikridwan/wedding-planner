import type { jsPDF } from 'jspdf';
import {
  COURIER_PRIME_BOLD_B64,
  COURIER_PRIME_REGULAR_B64,
  TAHOMA_BOLD_B64,
  TAHOMA_REGULAR_B64,
} from '../assets/pdfFontData';

export const PDF_FONT_SERIF = 'times';
export const PDF_FONT_MAIN = 'Tahoma';
export const PDF_FONT_MONO = 'CourierPrime';

/**
 * Registers Tahoma (main UI/body font) and CourierPrime (Monospace Typewriter for all numbers)
 * into a jsPDF instance so exported PDFs render identically across desktop and mobile viewers.
 */
export function registerPdfFonts(doc: jsPDF): void {
  doc.addFileToVFS('tahoma.ttf', TAHOMA_REGULAR_B64);
  doc.addFont('tahoma.ttf', PDF_FONT_MAIN, 'normal');

  doc.addFileToVFS('tahomabd.ttf', TAHOMA_BOLD_B64);
  doc.addFont('tahomabd.ttf', PDF_FONT_MAIN, 'bold');

  doc.addFileToVFS('CourierPrime-Regular.ttf', COURIER_PRIME_REGULAR_B64);
  doc.addFont('CourierPrime-Regular.ttf', PDF_FONT_MONO, 'normal');

  doc.addFileToVFS('CourierPrime-Bold.ttf', COURIER_PRIME_BOLD_B64);
  doc.addFont('CourierPrime-Bold.ttf', PDF_FONT_MONO, 'bold');
}
