import { jsPDF } from 'jspdf';
import {
  CLUB_LOGO_PATH,
  ClubSettings,
  PAYMENT_LABELS,
  Transaction,
} from '../types/pos';
import { formatDateTimeID, formatNumber, formatRupiah } from '../utils/format';

let cachedLogoDataUrl: string | null = null;
let cachedLogoAspect = 1;

async function loadGrayscaleLogoDataUrl(): Promise<{
  dataUrl: string;
  aspect: number;
} | null> {
  if (cachedLogoDataUrl) {
    return { dataUrl: cachedLogoDataUrl, aspect: cachedLogoAspect };
  }
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Logo gagal dimuat'));
      img.src = CLUB_LOGO_PATH;
    });

    const w = Math.min(320, img.naturalWidth || 240);
    const aspect = (img.naturalHeight || w) / (img.naturalWidth || w);
    const h = Math.max(40, Math.round(w * aspect));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    // Subtle grayscale for authentic thermal look
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      data[i] = lum;
      data[i + 1] = lum;
      data[i + 2] = lum;
    }
    ctx.putImageData(imgData, 0, 0);

    cachedLogoDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    cachedLogoAspect = aspect;
    return { dataUrl: cachedLogoDataUrl, aspect };
  } catch {
    return null;
  }
}

function drawReceiptContent(
  doc: jsPDF,
  tx: Transaction,
  settings: ClubSettings,
  logo: { dataUrl: string; aspect: number } | null,
  dryRun: boolean
): number {
  const is80 = settings.paperWidth === '80';
  const pageW = is80 ? 80 : 58;
  const marginX = is80 ? 5 : 3.5;
  const contentW = pageW - marginX * 2;
  const centerX = pageW / 2;

  const baseFont = is80 ? 8.5 : 7.2;
  const smallFont = is80 ? 7.5 : 6.4;
  const titleFont = is80 ? 11 : 9.2;
  const totalFont = is80 ? 10.5 : 9;
  const lineH = is80 ? 4.2 : 3.5;
  const smallLineH = is80 ? 3.6 : 3.0;

  let y = is80 ? 6 : 5;

  const drawDashedLine = () => {
    if (!dryRun) {
      doc.setDrawColor(140, 140, 140);
      doc.setLineWidth(0.2);
      doc.setLineDashPattern([1, 1], 0);
      doc.line(marginX, y, pageW - marginX, y);
      doc.setLineDashPattern([], 0);
    }
    y += is80 ? 3.2 : 2.8;
  };

  const drawPair = (left: string, right: string, bold = false, fontSize = baseFont) => {
    doc.setFont('courier', bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    if (!dryRun) {
      doc.text(left, marginX, y);
      doc.text(right, pageW - marginX, y, { align: 'right' });
    }
    y += lineH;
  };

  // Logo
  if (settings.printLogo && logo) {
    const logoW = is80 ? 20 : 16;
    const logoH = logoW * logo.aspect;
    if (!dryRun) {
      doc.addImage(logo.dataUrl, 'JPEG', centerX - logoW / 2, y, logoW, logoH);
    }
    y += logoH + 2.5;
  }

  // Club header
  doc.setFont('courier', 'bold');
  doc.setFontSize(titleFont);
  const clubLines = doc.splitTextToSize(settings.clubName.toUpperCase(), contentW) as string[];
  for (const line of clubLines) {
    if (!dryRun) doc.text(line, centerX, y, { align: 'center' });
    y += is80 ? 4.6 : 3.9;
  }

  doc.setFont('courier', 'normal');
  doc.setFontSize(smallFont);
  if (settings.clubSubtitle) {
    const subLines = doc.splitTextToSize(settings.clubSubtitle, contentW) as string[];
    for (const line of subLines) {
      if (!dryRun) doc.text(line, centerX, y, { align: 'center' });
      y += smallLineH;
    }
  }
  if (settings.address) {
    const addrLines = doc.splitTextToSize(settings.address, contentW) as string[];
    for (const line of addrLines) {
      if (!dryRun) doc.text(line, centerX, y, { align: 'center' });
      y += smallLineH;
    }
  }
  if (settings.phone) {
    if (!dryRun) doc.text(`Telp/WA: ${settings.phone}`, centerX, y, { align: 'center' });
    y += smallLineH;
  }

  y += 1.5;
  drawDashedLine();

  // Meta
  drawPair('No. Struk', tx.receiptNo, false, smallFont);
  drawPair('Tanggal', formatDateTimeID(tx.createdAt), false, smallFont);
  drawPair('Kasir', (tx.cashierName || '-').slice(0, 22), false, smallFont);

  if (tx.status === 'void') {
    doc.setFont('courier', 'bold');
    doc.setFontSize(smallFont);
    if (!dryRun) {
      doc.setTextColor(153, 27, 27);
      doc.text('*** TRANSAKSI DIBATALKAN ***', centerX, y + 0.5, { align: 'center' });
      doc.setTextColor(17, 24, 39);
    }
    y += lineH;
  }

  y += 0.5;
  drawDashedLine();

  // Line items
  for (const item of tx.items) {
    doc.setFont('courier', 'bold');
    doc.setFontSize(baseFont);
    const nameLines = doc.splitTextToSize(item.name, contentW) as string[];
    for (const line of nameLines) {
      if (!dryRun) doc.text(line, marginX, y);
      y += lineH;
    }
    drawPair(`  ${item.qty} x ${formatNumber(item.price)}`, formatNumber(item.subtotal), false, smallFont);
  }

  y += 0.5;
  drawDashedLine();

  // Totals
  drawPair(`Subtotal (${tx.totalQty} item)`, formatNumber(tx.subtotal), false, smallFont);
  if (tx.discount > 0) {
    drawPair('Diskon', `-${formatNumber(tx.discount)}`, false, smallFont);
  }
  y += 0.8;
  drawPair('TOTAL', formatRupiah(tx.total), true, totalFont);
  y += 0.4;
  drawPair('Metode', PAYMENT_LABELS[tx.paymentMethod], false, smallFont);
  drawPair('Dibayar', formatRupiah(tx.amountPaid), false, smallFont);
  if (tx.paymentMethod === 'tunai') {
    drawPair('Kembali', formatRupiah(tx.changeAmount), true, smallFont);
  }

  // Note / Void reason
  if (tx.note || (tx.status === 'void' && tx.voidReason)) {
    y += 0.5;
    drawDashedLine();
    doc.setFont('courier', 'normal');
    doc.setFontSize(smallFont);
    if (tx.note) {
      const noteLines = doc.splitTextToSize(`Catatan: ${tx.note}`, contentW) as string[];
      for (const line of noteLines) {
        if (!dryRun) doc.text(line, marginX, y);
        y += smallLineH;
      }
    }
    if (tx.status === 'void' && tx.voidReason) {
      const voidLines = doc.splitTextToSize(`Alasan Batal: ${tx.voidReason}`, contentW) as string[];
      if (!dryRun) doc.setTextColor(153, 27, 27);
      for (const line of voidLines) {
        if (!dryRun) doc.text(line, marginX, y);
        y += smallLineH;
      }
      if (!dryRun) doc.setTextColor(17, 24, 39);
    }
  }

  y += 1;
  drawDashedLine();

  // Footer
  doc.setFont('courier', 'normal');
  doc.setFontSize(smallFont);
  const footerLines = doc.splitTextToSize(
    settings.footerNote || 'Terima kasih atas kunjungan Anda.',
    contentW
  ) as string[];
  for (const line of footerLines) {
    if (!dryRun) doc.text(line, centerX, y, { align: 'center' });
    y += smallLineH;
  }

  y += is80 ? 6 : 5;
  return y;
}

export async function downloadReceiptPdf(
  tx: Transaction,
  settings: ClubSettings
): Promise<string> {
  const is80 = settings.paperWidth === '80';
  const pageW = is80 ? 80 : 58;
  const logo = settings.printLogo ? await loadGrayscaleLogoDataUrl() : null;

  // Pass 1: measure exact required roll height
  const measureDoc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pageW, 400],
  });
  const totalHeight = Math.max(70, Math.ceil(drawReceiptContent(measureDoc, tx, settings, logo, true)));

  // Pass 2: render final PDF sized precisely to thermal paper width & height
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pageW, totalHeight],
  });
  doc.setTextColor(17, 24, 39);
  drawReceiptContent(doc, tx, settings, logo, false);

  const fileName = `struk-${tx.receiptNo}.pdf`;
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);

  return fileName;
}
