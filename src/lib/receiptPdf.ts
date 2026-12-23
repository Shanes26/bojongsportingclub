import { jsPDF } from 'jspdf';
import {
  CLUB_LOGO_PATH,
  ClubSettings,
  PAYMENT_LABELS,
  PaymentMethod,
  Transaction,
} from '../types/pos';
import {
  formatDateTimeID,
  formatLongDateID,
  formatNumber,
  formatRupiah,
} from '../utils/format';
import { DailyRecapPrintData } from './thermalPrinter';

interface CachedLogo {
  key: string;
  dataUrl: string;
  aspect: number;
}

let cachedGrayLogo: CachedLogo | null = null;
let cachedColorLogo: CachedLogo | null = null;

function txTimestampMillis(tx: Transaction): number {
  const c = tx.createdAt;
  if (!c) return 0;
  if (c instanceof Date) return c.getTime();
  if (typeof c === 'object' && 'toMillis' in c && typeof c.toMillis === 'function') {
    return c.toMillis();
  }
  if (typeof c === 'object' && 'toDate' in c && typeof c.toDate === 'function') {
    return c.toDate().getTime();
  }
  return 0;
}

function formatTimeShortID(val: Transaction['createdAt']): string {
  const ms = val
    ? val instanceof Date
      ? val.getTime()
      : 'toDate' in val && typeof val.toDate === 'function'
        ? val.toDate().getTime()
        : 0
    : 0;
  if (!ms) return '-';
  return new Date(ms).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function triggerBlobDownload(doc: jsPDF, fileName: string): void {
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
}

async function loadLogoDataUrl(
  logoUrl: string | null | undefined,
  grayscale: boolean
): Promise<{ dataUrl: string; aspect: number } | null> {
  const key = logoUrl || CLUB_LOGO_PATH;
  const cached = grayscale ? cachedGrayLogo : cachedColorLogo;
  if (cached && cached.key === key) {
    return { dataUrl: cached.dataUrl, aspect: cached.aspect };
  }

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Logo gagal dimuat'));
      img.src = key;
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

    if (grayscale) {
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
        data[i] = lum;
        data[i + 1] = lum;
        data[i + 2] = lum;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    const result: CachedLogo = {
      key,
      dataUrl: canvas.toDataURL('image/jpeg', 0.9),
      aspect,
    };

    if (grayscale) {
      cachedGrayLogo = result;
    } else {
      cachedColorLogo = result;
    }
    return { dataUrl: result.dataUrl, aspect: result.aspect };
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
  settings: ClubSettings,
  logoUrl?: string | null
): Promise<string> {
  const is80 = settings.paperWidth === '80';
  const pageW = is80 ? 80 : 58;
  const logo = settings.printLogo ? await loadLogoDataUrl(logoUrl, true) : null;

  const measureDoc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pageW, 400],
  });
  const totalHeight = Math.max(70, Math.ceil(drawReceiptContent(measureDoc, tx, settings, logo, true)));

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pageW, totalHeight],
  });
  doc.setTextColor(17, 24, 39);
  drawReceiptContent(doc, tx, settings, logo, false);

  const fileName = `struk-${tx.receiptNo}.pdf`;
  triggerBlobDownload(doc, fileName);
  return fileName;
}

export async function downloadAllReceiptsPdf(
  transactions: Transaction[],
  settings: ClubSettings,
  dateKey: string,
  logoUrl?: string | null
): Promise<string> {
  if (transactions.length === 0) {
    throw new Error('Tidak ada transaksi pada tanggal ini.');
  }

  const ordered = [...transactions].sort(
    (a, b) => txTimestampMillis(a) - txTimestampMillis(b)
  );
  const is80 = settings.paperWidth === '80';
  const pageW = is80 ? 80 : 58;
  const logo = settings.printLogo ? await loadLogoDataUrl(logoUrl, true) : null;

  const measureDoc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pageW, 400],
  });

  const heights = ordered.map((tx) =>
    Math.max(70, Math.ceil(drawReceiptContent(measureDoc, tx, settings, logo, true)))
  );

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pageW, heights[0]],
  });

  ordered.forEach((tx, index) => {
    if (index > 0) {
      doc.addPage([pageW, heights[index]], 'portrait');
    }
    doc.setTextColor(17, 24, 39);
    drawReceiptContent(doc, tx, settings, logo, false);
  });

  const fileName = `semua-struk-BSC-${dateKey}.pdf`;
  triggerBlobDownload(doc, fileName);
  return fileName;
}

export async function downloadDailyReportPdf(
  recap: DailyRecapPrintData,
  transactions: Transaction[],
  settings: ClubSettings,
  logoUrl?: string | null
): Promise<string> {
  const ordered = [...transactions].sort(
    (a, b) => txTimestampMillis(a) - txTimestampMillis(b)
  );

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const pageH = 297;
  const marginX = 14;
  const contentW = pageW - marginX * 2;
  const bottomLimit = pageH - 18;
  let y = 14;

  const logo = await loadLogoDataUrl(logoUrl, false);

  // Header brand block
  let textStartX = marginX;
  if (logo) {
    const logoW = 18;
    const logoH = Math.min(20, logoW * logo.aspect);
    doc.addImage(logo.dataUrl, 'JPEG', marginX, y, logoW, logoH);
    textStartX = marginX + logoW + 5;
  }

  doc.setTextColor(27, 42, 107); // #1B2A6B
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(settings.clubName.toUpperCase(), textStartX, y + 6);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const subParts = [settings.clubSubtitle, settings.address, settings.phone ? `Telp/WA: ${settings.phone}` : '']
    .filter(Boolean)
    .join('  •  ');
  if (subParts) {
    const subLines = doc.splitTextToSize(subParts, contentW - (textStartX - marginX)) as string[];
    doc.text(subLines.slice(0, 2), textStartX, y + 11.5);
  }

  // Right report title badge
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('LAPORAN HARIAN KASIR', pageW - marginX, y + 6, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(formatLongDateID(recap.dateKey), pageW - marginX, y + 11.5, { align: 'right' });

  y += 22;
  doc.setDrawColor(27, 42, 107);
  doc.setLineWidth(0.7);
  doc.line(marginX, y, pageW - marginX, y);
  y += 6;

  // KPI cards (4 columns)
  const gap = 3;
  const kpiW = (contentW - gap * 3) / 4;
  const kpiH = 19;

  const drawKpi = (
    idx: number,
    label: string,
    value: string,
    variant: 'primary' | 'default' | 'danger'
  ) => {
    const x = marginX + idx * (kpiW + gap);
    if (variant === 'primary') {
      doc.setFillColor(27, 42, 107);
      doc.roundedRect(x, y, kpiW, kpiH, 2, 2, 'F');
      doc.setTextColor(191, 219, 254);
    } else {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(x, y, kpiW, kpiH, 2, 2, 'FD');
      doc.setTextColor(100, 116, 139);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(label, x + 3.5, y + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(variant === 'primary' ? 11.5 : 12.5);
    if (variant === 'primary') doc.setTextColor(255, 255, 255);
    else if (variant === 'danger') doc.setTextColor(185, 28, 28);
    else doc.setTextColor(15, 23, 42);
    doc.text(value, x + 3.5, y + 14);
  };

  drawKpi(0, 'Total Pendapatan', formatRupiah(recap.totalRevenue), 'primary');
  drawKpi(1, 'Tiket & Sewa', `${recap.totalTickets} item`, 'default');
  drawKpi(2, 'Transaksi Sah', String(recap.totalTransactions), 'default');
  drawKpi(3, 'Dibatalkan (Void)', String(recap.voidCount), 'danger');
  y += kpiH + 8;

  // Section 1: Payment Breakdown Table
  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage('a4', 'portrait');
      y = 16;
    }
  };

  const drawSectionTitle = (title: string) => {
    ensureSpace(16);
    doc.setTextColor(27, 42, 107);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(title, marginX, y);
    y += 4;
  };

  drawSectionTitle('Ringkasan Metode Pembayaran');

  const payCols = [
    { label: 'Metode', x: marginX + 2.5, align: 'left' as const },
    { label: 'Transaksi', x: marginX + 95, align: 'right' as const },
    { label: 'Porsi', x: marginX + 128, align: 'right' as const },
    { label: 'Nominal', x: pageW - marginX - 2.5, align: 'right' as const },
  ];

  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, y, contentW, 7, 'F');
  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  for (const col of payCols) {
    doc.text(col.label, col.x, y + 4.8, { align: col.align });
  }
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  (['tunai', 'qris', 'transfer'] as PaymentMethod[]).forEach((method) => {
    const row = recap.byPayment[method];
    const pct = recap.totalRevenue > 0 ? Math.round((row.total / recap.totalRevenue) * 100) : 0;
    doc.setTextColor(15, 23, 42);
    doc.text(PAYMENT_LABELS[method], payCols[0].x, y + 4.8);
    doc.text(String(row.count), payCols[1].x, y + 4.8, { align: 'right' });
    doc.text(`${pct}%`, payCols[2].x, y + 4.8, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(formatRupiah(row.total), payCols[3].x, y + 4.8, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, y + 6.8, pageW - marginX, y + 6.8);
    y += 7;
  });

  y += 6;

  // Section 2: Per Ticket Type Table
  drawSectionTitle('Penjualan Per Jenis Tiket & Sewa');
  const itemCols = [
    { label: 'Nama Item', x: marginX + 2.5, align: 'left' as const },
    { label: 'Jumlah Terjual', x: marginX + 128, align: 'right' as const },
    { label: 'Subtotal', x: pageW - marginX - 2.5, align: 'right' as const },
  ];

  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, y, contentW, 7, 'F');
  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  for (const col of itemCols) {
    doc.text(col.label, col.x, y + 4.8, { align: col.align });
  }
  y += 7;

  if (recap.byItem.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Belum ada penjualan tercatat pada tanggal ini.', marginX + 2.5, y + 5);
    y += 8;
  } else {
    doc.setFontSize(8.5);
    recap.byItem.forEach((item) => {
      ensureSpace(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      const nameText = item.name.length > 52 ? `${item.name.slice(0, 50)}..` : item.name;
      doc.text(nameText, itemCols[0].x, y + 4.8);
      doc.text(`${item.qty} pcs`, itemCols[1].x, y + 4.8, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(formatRupiah(item.total), itemCols[2].x, y + 4.8, { align: 'right' });
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(marginX, y + 6.8, pageW - marginX, y + 6.8);
      y += 7;
    });
  }

  y += 6;

  // Section 3: Full Transactions Table
  drawSectionTitle(`Daftar Transaksi (${ordered.length} catatan)`);

  const drawTxHeader = () => {
    doc.setFillColor(27, 42, 107);
    doc.rect(marginX, y, contentW, 7.2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('No', marginX + 2, y + 4.9);
    doc.text('No. Struk', marginX + 10, y + 4.9);
    doc.text('Jam', marginX + 49, y + 4.9);
    doc.text('Kasir', marginX + 63, y + 4.9);
    doc.text('Metode', marginX + 104, y + 4.9);
    doc.text('Qty', marginX + 129, y + 4.9, { align: 'right' });
    doc.text('Total', marginX + 158, y + 4.9, { align: 'right' });
    doc.text('Status', pageW - marginX - 2, y + 4.9, { align: 'right' });
    y += 7.2;
  };

  ensureSpace(16);
  drawTxHeader();

  if (ordered.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Tidak ada transaksi pada tanggal ini.', marginX + 2.5, y + 5);
  } else {
    ordered.forEach((tx, idx) => {
      if (y + 7 > bottomLimit) {
        doc.addPage('a4', 'portrait');
        y = 16;
        drawTxHeader();
      }
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, contentW, 6.5, 'F');
      }
      const isVoid = tx.status === 'void';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(isVoid ? 153 : 15, isVoid ? 27 : 23, isVoid ? 27 : 42);

      doc.text(String(idx + 1), marginX + 2, y + 4.5);
      doc.text(tx.receiptNo, marginX + 10, y + 4.5);
      doc.text(formatTimeShortID(tx.createdAt), marginX + 49, y + 4.5);
      const cashier = (tx.cashierName || '-').slice(0, 18);
      doc.text(cashier, marginX + 63, y + 4.5);
      doc.text(PAYMENT_LABELS[tx.paymentMethod], marginX + 104, y + 4.5);
      doc.text(String(tx.totalQty), marginX + 129, y + 4.5, { align: 'right' });
      doc.setFont('helvetica', isVoid ? 'normal' : 'bold');
      doc.text(formatNumber(tx.total), marginX + 158, y + 4.5, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(isVoid ? 'Batal' : 'Sah', pageW - marginX - 2, y + 4.5, { align: 'right' });

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.15);
      doc.line(marginX, y + 6.5, pageW - marginX, y + 6.5);
      y += 6.5;
    });
  }

  // Footer with timestamp & page numbers on every page
  const pageCount = doc.getNumberOfPages();
  const printedAt = formatDateTimeID(new Date());
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageH - 12, pageW - marginX, pageH - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Dicetak: ${printedAt}  •  ${settings.clubName}`, marginX, pageH - 7.5);
    doc.text(`Halaman ${p} dari ${pageCount}`, pageW - marginX, pageH - 7.5, { align: 'right' });
  }

  const fileName = `laporan-harian-BSC-${recap.dateKey}.pdf`;
  triggerBlobDownload(doc, fileName);
  return fileName;
}
