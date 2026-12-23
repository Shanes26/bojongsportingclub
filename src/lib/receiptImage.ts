import {
  CLUB_LOGO_PATH,
  ClubSettings,
  PAYMENT_LABELS,
  Transaction,
} from '../types/pos';
import { formatDateTimeID, formatNumber, formatRupiah } from '../utils/format';

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        // Hard-break exceptionally long single token
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

async function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Logo failed'));
      img.src = src;
    });
    return img;
  } catch {
    return null;
  }
}

function renderReceipt(
  ctx: CanvasRenderingContext2D,
  tx: Transaction,
  settings: ClubSettings,
  logoImg: HTMLImageElement | null,
  dryRun: boolean
): number {
  const outerW = 760;
  const cardX = 32;
  const cardY = 32;
  const cardW = outerW - cardX * 2;
  const padX = 46;
  const innerX = cardX + padX;
  const innerR = cardX + cardW - padX;
  const contentW = innerR - innerX;
  const centerX = outerW / 2;

  const sans = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  const mono = '"JetBrains Mono", ui-monospace, Menlo, monospace';

  let y = cardY + 12; // Leaves room for top navy accent strip

  const drawDashedLine = () => {
    if (!dryRun) {
      ctx.save();
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(innerX, y);
      ctx.lineTo(innerR, y);
      ctx.stroke();
      ctx.restore();
    }
    y += 28;
  };

  const drawRow = (
    left: string,
    right: string,
    opts?: {
      leftColor?: string;
      rightColor?: string;
      leftFont?: string;
      rightFont?: string;
      lineHeight?: number;
    }
  ) => {
    const lh = opts?.lineHeight ?? 34;
    if (!dryRun) {
      ctx.textBaseline = 'alphabetic';
      ctx.font = opts?.leftFont ?? `500 22px ${sans}`;
      ctx.fillStyle = opts?.leftColor ?? '#64748B';
      ctx.textAlign = 'left';
      ctx.fillText(left, innerX, y);

      ctx.font = opts?.rightFont ?? `600 22px ${mono}`;
      ctx.fillStyle = opts?.rightColor ?? '#0F172A';
      ctx.textAlign = 'right';
      ctx.fillText(right, innerR, y);
    }
    y += lh;
  };

  y += 28;

  // Logo
  if (settings.printLogo && logoImg) {
    const maxW = 148;
    const maxH = 148;
    const ratio = Math.min(maxW / (logoImg.naturalWidth || maxW), maxH / (logoImg.naturalHeight || maxH));
    const drawW = Math.round((logoImg.naturalWidth || maxW) * ratio);
    const drawH = Math.round((logoImg.naturalHeight || maxH) * ratio);
    if (!dryRun) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(centerX - drawW / 2 - 4, y - 4, drawW + 8, drawH + 8);
      ctx.drawImage(logoImg, centerX - drawW / 2, y, drawW, drawH);
    }
    y += drawH + 26;
  }

  // Club Name
  ctx.font = `700 32px ${sans}`;
  const clubLines = wrapLines(ctx, settings.clubName.toUpperCase(), contentW);
  for (const line of clubLines) {
    if (!dryRun) {
      ctx.fillStyle = '#1B2A6B';
      ctx.textAlign = 'center';
      ctx.fillText(line, centerX, y);
    }
    y += 38;
  }

  // Subtitle
  if (settings.clubSubtitle) {
    ctx.font = `500 22px ${sans}`;
    const subLines = wrapLines(ctx, settings.clubSubtitle, contentW);
    for (const line of subLines) {
      if (!dryRun) {
        ctx.fillStyle = '#334155';
        ctx.textAlign = 'center';
        ctx.fillText(line, centerX, y);
      }
      y += 29;
    }
  }

  // Address & Phone
  ctx.font = `400 19px ${sans}`;
  if (settings.address) {
    const addrLines = wrapLines(ctx, settings.address, contentW);
    for (const line of addrLines) {
      if (!dryRun) {
        ctx.fillStyle = '#64748B';
        ctx.textAlign = 'center';
        ctx.fillText(line, centerX, y);
      }
      y += 25;
    }
  }
  if (settings.phone) {
    if (!dryRun) {
      ctx.fillStyle = '#64748B';
      ctx.textAlign = 'center';
      ctx.fillText(`Telp/WA: ${settings.phone}`, centerX, y);
    }
    y += 25;
  }

  // Status banner (LUNAS / DIBATALKAN)
  y += 14;
  const isVoid = tx.status === 'void';
  const statusLabel = isVoid ? 'TRANSAKSI DIBATALKAN' : 'PEMBAYARAN LUNAS';
  if (!dryRun) {
    drawRoundedRect(ctx, centerX - 165, y - 24, 330, 42, 21);
    ctx.fillStyle = isVoid ? '#FEE2E2' : '#DCFCE7';
    ctx.fill();
    ctx.font = `700 18px ${sans}`;
    ctx.fillStyle = isVoid ? '#991B1B' : '#166534';
    ctx.textAlign = 'center';
    ctx.fillText(statusLabel, centerX, y + 3);
  }
  y += 42;

  drawDashedLine();

  // Receipt Meta
  drawRow('No. Struk', tx.receiptNo, {
    leftFont: `500 20px ${sans}`,
    rightFont: `700 20px ${mono}`,
    lineHeight: 33,
  });
  drawRow('Tanggal', formatDateTimeID(tx.createdAt), {
    leftFont: `500 20px ${sans}`,
    rightFont: `500 20px ${mono}`,
    lineHeight: 33,
  });
  drawRow('Kasir', (tx.cashierName || '-').slice(0, 26), {
    leftFont: `500 20px ${sans}`,
    rightFont: `500 20px ${sans}`,
    lineHeight: 32,
  });

  y += 6;
  drawDashedLine();

  // Items header label
  if (!dryRun) {
    ctx.font = `700 18px ${sans}`;
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'left';
    ctx.fillText('RINCIAN TIKET & SEWA', innerX, y);
  }
  y += 30;

  // Line items
  for (const item of tx.items) {
    ctx.font = `700 23px ${sans}`;
    const nameLines = wrapLines(ctx, item.name, contentW);
    for (const line of nameLines) {
      if (!dryRun) {
        ctx.fillStyle = '#0F172A';
        ctx.textAlign = 'left';
        ctx.fillText(line, innerX, y);
      }
      y += 30;
    }
    drawRow(
      `${item.qty} x Rp ${formatNumber(item.price)}`,
      `Rp ${formatNumber(item.subtotal)}`,
      {
        leftColor: '#64748B',
        leftFont: `400 20px ${mono}`,
        rightColor: '#0F172A',
        rightFont: `600 21px ${mono}`,
        lineHeight: 38,
      }
    );
  }

  y += 4;
  drawDashedLine();

  // Subtotal & Discount
  drawRow(`Subtotal (${tx.totalQty} item)`, formatRupiah(tx.subtotal), {
    leftFont: `500 21px ${sans}`,
    rightFont: `500 21px ${mono}`,
    lineHeight: 34,
  });
  if (tx.discount > 0) {
    drawRow('Diskon', `-${formatRupiah(tx.discount)}`, {
      leftFont: `500 21px ${sans}`,
      rightFont: `600 21px ${mono}`,
      rightColor: '#B91C1C',
      lineHeight: 34,
    });
  }

  // Highlighted Total Bar
  y += 6;
  if (!dryRun) {
    drawRoundedRect(ctx, innerX, y - 28, contentW, 64, 14);
    ctx.fillStyle = '#1B2A6B';
    ctx.fill();
    ctx.font = `700 24px ${sans}`;
    ctx.fillStyle = '#DBEAFE';
    ctx.textAlign = 'left';
    ctx.fillText('TOTAL BAYAR', innerX + 22, y + 12);

    ctx.font = `700 29px ${mono}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'right';
    ctx.fillText(formatRupiah(tx.total), innerR - 22, y + 14);
  }
  y += 62;

  // Payment breakdown
  drawRow('Metode Bayar', PAYMENT_LABELS[tx.paymentMethod], {
    leftFont: `500 21px ${sans}`,
    rightFont: `600 21px ${sans}`,
    lineHeight: 34,
  });
  drawRow('Dibayar', formatRupiah(tx.amountPaid), {
    leftFont: `500 21px ${sans}`,
    rightFont: `500 21px ${mono}`,
    lineHeight: 34,
  });
  if (tx.paymentMethod === 'tunai') {
    drawRow('Kembalian', formatRupiah(tx.changeAmount), {
      leftColor: '#0369A1',
      rightColor: '#0369A1',
      leftFont: `700 21px ${sans}`,
      rightFont: `700 22px ${mono}`,
      lineHeight: 36,
    });
  }

  // Note / Void reason
  if (tx.note || (isVoid && tx.voidReason)) {
    y += 6;
    drawDashedLine();
    ctx.font = `500 19px ${sans}`;
    if (tx.note) {
      const noteLines = wrapLines(ctx, `Catatan: ${tx.note}`, contentW);
      for (const line of noteLines) {
        if (!dryRun) {
          ctx.fillStyle = '#334155';
          ctx.textAlign = 'left';
          ctx.fillText(line, innerX, y);
        }
        y += 26;
      }
    }
    if (isVoid && tx.voidReason) {
      const voidLines = wrapLines(ctx, `Alasan Batal: ${tx.voidReason}`, contentW);
      for (const line of voidLines) {
        if (!dryRun) {
          ctx.fillStyle = '#991B1B';
          ctx.textAlign = 'left';
          ctx.fillText(line, innerX, y);
        }
        y += 26;
      }
    }
  }

  y += 12;
  drawDashedLine();

  // Footer message
  ctx.font = `500 20px ${sans}`;
  const footerLines = wrapLines(
    ctx,
    settings.footerNote || 'Terima kasih atas kunjungan Anda.',
    contentW
  );
  for (const line of footerLines) {
    if (!dryRun) {
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.fillText(line, centerX, y);
    }
    y += 27;
  }

  y += 12;
  if (!dryRun) {
    ctx.font = `400 16px ${sans}`;
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'center';
    ctx.fillText('Struk Digital Resmi • Simpan sebagai bukti pembayaran', centerX, y);
  }
  y += 38;

  return y + 32; // Outer bottom canvas padding
}

export async function generateReceiptImageBlob(
  tx: Transaction,
  settings: ClubSettings,
  logoUrl?: string | null
): Promise<{ blob: Blob; fileName: string }> {
  // Ensure web fonts are ready if supported so text width measurement is crisp
  try {
    if ('fonts' in document) {
      await Promise.race([
        document.fonts.ready,
        new Promise((r) => window.setTimeout(r, 400)),
      ]);
    }
  } catch {
    // Ignore font wait failure
  }

  const logoImg = settings.printLogo
    ? await loadImageSafe(logoUrl || CLUB_LOGO_PATH)
    : null;

  const outerW = 760;
  const cardX = 32;
  const cardY = 32;
  const cardW = outerW - cardX * 2;

  // Pass 1: Measure exact height
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = outerW;
  measureCanvas.height = 100;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('Browser tidak mendukung pembuatan gambar struk.');
  }
  const totalH = Math.ceil(renderReceipt(mCtx, tx, settings, logoImg, true));

  // Pass 2: Render crisp final card
  const canvas = document.createElement('canvas');
  canvas.width = outerW;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pembuatan gambar struk.');
  }

  // Soft slate backdrop
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, 0, outerW, totalH);

  // White receipt card with subtle shadow & border
  const cardH = totalH - cardY * 2;
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // Clip top navy accent strip to card rounded corners
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.clip();
  ctx.fillStyle = '#1B2A6B';
  ctx.fillRect(cardX, cardY, cardW, 14);
  ctx.restore();

  renderReceipt(ctx, tx, settings, logoImg, false);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1)
  );
  if (!blob) {
    throw new Error('Gagal mengonversi struk menjadi gambar PNG.');
  }

  return {
    blob,
    fileName: `struk-${tx.receiptNo}.png`,
  };
}

export function triggerImageDownload(blob: Blob, fileName: string): void {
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

export async function downloadReceiptImage(
  tx: Transaction,
  settings: ClubSettings,
  logoUrl?: string | null
): Promise<string> {
  const { blob, fileName } = await generateReceiptImageBlob(tx, settings, logoUrl);
  triggerImageDownload(blob, fileName);
  return fileName;
}

export async function shareReceiptImageToWhatsApp(
  tx: Transaction,
  settings: ClubSettings,
  logoUrl?: string | null
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const { blob, fileName } = await generateReceiptImageBlob(tx, settings, logoUrl);
  const file = new File([blob], fileName, { type: 'image/png' });

  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
  };

  if (typeof nav.share === 'function' && typeof nav.canShare === 'function') {
    const shareData: ShareData = {
      files: [file],
      title: `Struk ${tx.receiptNo} - ${settings.clubName}`,
      text: `Struk pembayaran ${settings.clubName} (${tx.receiptNo}) · Total ${formatRupiah(tx.total)}`,
    };
    if (nav.canShare(shareData)) {
      try {
        await nav.share(shareData);
        return 'shared';
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return 'cancelled';
        }
        // Fall through to download fallback
      }
    }
  }

  triggerImageDownload(blob, fileName);
  return 'downloaded';
}
