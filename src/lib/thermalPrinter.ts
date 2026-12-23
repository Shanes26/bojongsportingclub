import {
  CLUB_LOGO_PATH,
  ClubSettings,
  PAYMENT_LABELS,
  PaperWidth,
  Transaction,
} from '../types/pos';
import { formatDateTimeID, formatLongDateID, formatNumber, formatRupiah } from '../utils/format';

// Common BLE GATT Service UUIDs used by portable 58mm/80mm Bluetooth thermal printers
// (RPP02N, EPPOS, Panda, VSC, MPT-II, Gprinter, Xprinter, InnerPrinter, Bellav, etc.)
const KNOWN_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
];

interface MinimalBluetoothCharacteristic {
  properties: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValue: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
}

interface MinimalBluetoothService {
  getCharacteristics: () => Promise<MinimalBluetoothCharacteristic[]>;
}

interface MinimalBluetoothGattServer {
  connected: boolean;
  connect: () => Promise<MinimalBluetoothGattServer>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<MinimalBluetoothService[]>;
  getPrimaryService: (uuid: string) => Promise<MinimalBluetoothService>;
}

interface MinimalBluetoothDevice {
  id: string;
  name?: string;
  gatt?: MinimalBluetoothGattServer;
  addEventListener: (event: string, cb: () => void) => void;
  removeEventListener: (event: string, cb: () => void) => void;
}

interface NavigatorWithBluetooth extends Navigator {
  bluetooth?: {
    requestDevice: (options: {
      acceptAllDevices?: boolean;
      filters?: Array<{ services?: string[]; namePrefix?: string }>;
      optionalServices?: string[];
    }) => Promise<MinimalBluetoothDevice>;
  };
}

export interface PrinterConnectionState {
  device: MinimalBluetoothDevice | null;
  characteristic: MinimalBluetoothCharacteristic | null;
  deviceName: string | null;
  connected: boolean;
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithBluetooth).bluetooth);
}

export function isAndroidDevice(): boolean {
  return typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
}

export function getColsForPaper(paperWidth: PaperWidth): number {
  return paperWidth === '80' ? 48 : 32;
}

function lineDivider(cols: number, char = '-'): string {
  return char.repeat(cols);
}

function formatLeftRight(left: string, right: string, cols: number): string {
  const cleanLeft = left.replace(/\s+/g, ' ');
  const cleanRight = right.replace(/\s+/g, ' ');
  const space = cols - cleanLeft.length - cleanRight.length;
  if (space >= 1) {
    return cleanLeft + ' '.repeat(space) + cleanRight;
  }
  const maxLeft = Math.max(1, cols - cleanRight.length - 1);
  return cleanLeft.slice(0, maxLeft) + ' ' + cleanRight;
}

function wrapText(text: string, cols: number): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word.slice(0, cols);
    } else if (current.length + 1 + word.length <= cols) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word.slice(0, cols);
    }
  }
  if (current) lines.push(current);
  return lines;
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function encodeAsciiSafe(text: string): Uint8Array {
  const encoder = new TextEncoder();
  // Normalize Indonesian accents / symbols to thermal-printer safe ASCII
  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E\n]/g, ' ');
  return encoder.encode(normalized);
}

// Convert club logo image into ESC/POS GS v 0 1-bit monochrome raster bytes
async function buildLogoRasterBytes(
  paperWidth: PaperWidth,
  logoUrl?: string | null
): Promise<Uint8Array | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Logo load failed'));
      img.src = logoUrl || CLUB_LOGO_PATH;
    });

    const maxWidth = paperWidth === '80' ? 220 : 184;
    const width = Math.ceil(maxWidth / 8) * 8;
    const scale = width / img.naturalWidth;
    const height = Math.max(24, Math.min(220, Math.round(img.naturalHeight * scale)));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height).data;
    const bytesPerRow = width / 8;
    const raster = new Uint8Array(bytesPerRow * height);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];
        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
        // Dark pixels become printed dots (bit 1)
        if (luminance < 165) {
          raster[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
        }
      }
    }

    const xL = bytesPerRow & 0xff;
    const xH = (bytesPerRow >> 8) & 0xff;
    const yL = height & 0xff;
    const yH = (height >> 8) & 0xff;

    return concatBytes([
      new Uint8Array([0x1d, 0x76, 0x30, 0x00, xL, xH, yL, yH]),
      raster,
      encodeAsciiSafe('\n'),
    ]);
  } catch {
    return null;
  }
}

// ESC/POS Command helpers
const ESC = 0x1b;
const GS = 0x1d;
const CMD_INIT = new Uint8Array([ESC, 0x40]);
const CMD_ALIGN_LEFT = new Uint8Array([ESC, 0x61, 0x00]);
const CMD_ALIGN_CENTER = new Uint8Array([ESC, 0x61, 0x01]);
const CMD_BOLD_ON = new Uint8Array([ESC, 0x45, 0x01]);
const CMD_BOLD_OFF = new Uint8Array([ESC, 0x45, 0x00]);
const CMD_DOUBLE_ON = new Uint8Array([GS, 0x21, 0x11]);
const CMD_NORMAL = new Uint8Array([GS, 0x21, 0x00]);
const CMD_FEED_AND_CUT = new Uint8Array([ESC, 0x64, 0x04, GS, 0x56, 0x42, 0x00]);

export async function buildReceiptEscPosBytes(
  tx: Transaction,
  settings: ClubSettings,
  logoUrl?: string | null
): Promise<Uint8Array> {
  const cols = getColsForPaper(settings.paperWidth);
  const parts: Uint8Array[] = [CMD_INIT, CMD_ALIGN_CENTER];

  if (settings.printLogo) {
    const logoBytes = await buildLogoRasterBytes(settings.paperWidth, logoUrl);
    if (logoBytes) {
      parts.push(logoBytes);
    }
  }

  parts.push(CMD_BOLD_ON, encodeAsciiSafe(`${settings.clubName.toUpperCase()}\n`), CMD_BOLD_OFF);
  if (settings.clubSubtitle) {
    parts.push(encodeAsciiSafe(`${settings.clubSubtitle}\n`));
  }
  if (settings.address) {
    for (const line of wrapText(settings.address, cols)) {
      parts.push(encodeAsciiSafe(`${line}\n`));
    }
  }
  if (settings.phone) {
    parts.push(encodeAsciiSafe(`Telp/WA: ${settings.phone}\n`));
  }

  parts.push(CMD_ALIGN_LEFT);
  parts.push(encodeAsciiSafe(`${lineDivider(cols, '=')}\n`));
  parts.push(encodeAsciiSafe(`${formatLeftRight('No. Struk', tx.receiptNo, cols)}\n`));
  parts.push(encodeAsciiSafe(`${formatLeftRight('Tanggal', formatDateTimeID(tx.createdAt), cols)}\n`));
  parts.push(encodeAsciiSafe(`${formatLeftRight('Kasir', tx.cashierName || '-', cols)}\n`));
  if (tx.status === 'void') {
    parts.push(CMD_BOLD_ON, encodeAsciiSafe('*** TRANSAKSI DIBATALKAN ***\n'), CMD_BOLD_OFF);
  }
  parts.push(encodeAsciiSafe(`${lineDivider(cols, '-')}\n`));

  for (const item of tx.items) {
    for (const nameLine of wrapText(item.name, cols)) {
      parts.push(encodeAsciiSafe(`${nameLine}\n`));
    }
    const leftQty = `  ${item.qty} x ${formatNumber(item.price)}`;
    const rightSub = formatNumber(item.subtotal);
    parts.push(encodeAsciiSafe(`${formatLeftRight(leftQty, rightSub, cols)}\n`));
  }

  parts.push(encodeAsciiSafe(`${lineDivider(cols, '-')}\n`));
  parts.push(encodeAsciiSafe(`${formatLeftRight(`Subtotal (${tx.totalQty} item)`, formatNumber(tx.subtotal), cols)}\n`));
  if (tx.discount > 0) {
    parts.push(encodeAsciiSafe(`${formatLeftRight('Diskon', `-${formatNumber(tx.discount)}`, cols)}\n`));
  }

  parts.push(CMD_BOLD_ON, CMD_DOUBLE_ON);
  const compactTotalLeft = 'TOTAL';
  const compactTotalRight = formatNumber(tx.total);
  const halfCols = Math.max(16, Math.floor(cols / 2));
  parts.push(encodeAsciiSafe(`${formatLeftRight(compactTotalLeft, compactTotalRight, halfCols)}\n`));
  parts.push(CMD_NORMAL, CMD_BOLD_OFF);

  parts.push(encodeAsciiSafe(`${formatLeftRight('Metode', PAYMENT_LABELS[tx.paymentMethod], cols)}\n`));
  parts.push(encodeAsciiSafe(`${formatLeftRight('Dibayar', formatNumber(tx.amountPaid), cols)}\n`));
  if (tx.paymentMethod === 'tunai') {
    parts.push(encodeAsciiSafe(`${formatLeftRight('Kembali', formatNumber(tx.changeAmount), cols)}\n`));
  }

  if (tx.note) {
    parts.push(encodeAsciiSafe(`${lineDivider(cols, '-')}\n`));
    for (const line of wrapText(`Catatan: ${tx.note}`, cols)) {
      parts.push(encodeAsciiSafe(`${line}\n`));
    }
  }

  if (tx.status === 'void' && tx.voidReason) {
    for (const line of wrapText(`Alasan Batal: ${tx.voidReason}`, cols)) {
      parts.push(encodeAsciiSafe(`${line}\n`));
    }
  }

  parts.push(encodeAsciiSafe(`${lineDivider(cols, '=')}\n`));
  parts.push(CMD_ALIGN_CENTER);
  for (const line of wrapText(settings.footerNote || 'Terima kasih atas kunjungan Anda.', cols)) {
    parts.push(encodeAsciiSafe(`${line}\n`));
  }
  parts.push(encodeAsciiSafe('\n'), CMD_FEED_AND_CUT);

  return concatBytes(parts);
}

export async function buildTestPrintEscPosBytes(
  settings: ClubSettings,
  logoUrl?: string | null
): Promise<Uint8Array> {
  const cols = getColsForPaper(settings.paperWidth);
  const parts: Uint8Array[] = [CMD_INIT, CMD_ALIGN_CENTER];

  if (settings.printLogo) {
    const logoBytes = await buildLogoRasterBytes(settings.paperWidth, logoUrl);
    if (logoBytes) parts.push(logoBytes);
  }

  parts.push(CMD_BOLD_ON, encodeAsciiSafe(`${settings.clubName.toUpperCase()}\n`), CMD_BOLD_OFF);
  parts.push(encodeAsciiSafe('TES CETAK PRINTER BLUETOOTH\n'));
  parts.push(encodeAsciiSafe(`${lineDivider(cols, '-')}\n`));
  parts.push(CMD_ALIGN_LEFT);
  parts.push(encodeAsciiSafe(`${formatLeftRight('Lebar Kertas', `${settings.paperWidth} mm (${cols} kol)`, cols)}\n`));
  parts.push(encodeAsciiSafe(`${formatLeftRight('Waktu Tes', formatDateTimeID(new Date()), cols)}\n`));
  parts.push(encodeAsciiSafe(`${lineDivider(cols, '-')}\n`));
  parts.push(CMD_ALIGN_CENTER);
  parts.push(encodeAsciiSafe('Koneksi printer berhasil!\nSiap mencetak struk tiket.\n\n'));
  parts.push(CMD_FEED_AND_CUT);

  return concatBytes(parts);
}

export interface DailyRecapPrintData {
  dateKey: string;
  totalRevenue: number;
  totalTickets: number;
  totalTransactions: number;
  voidCount: number;
  byPayment: Record<'tunai' | 'qris' | 'transfer', { count: number; total: number }>;
  byItem: Array<{ name: string; qty: number; total: number }>;
}

export async function buildDailyRecapEscPosBytes(
  recap: DailyRecapPrintData,
  settings: ClubSettings
): Promise<Uint8Array> {
  const cols = getColsForPaper(settings.paperWidth);
  const parts: Uint8Array[] = [CMD_INIT, CMD_ALIGN_CENTER];

  parts.push(CMD_BOLD_ON, encodeAsciiSafe(`${settings.clubName.toUpperCase()}\n`), CMD_BOLD_OFF);
  parts.push(encodeAsciiSafe('LAPORAN TUTUP KASIR\n'));
  parts.push(encodeAsciiSafe(`${formatLongDateID(recap.dateKey)}\n`));
  parts.push(CMD_ALIGN_LEFT);
  parts.push(encodeAsciiSafe(`${lineDivider(cols, '=')}\n`));
  parts.push(encodeAsciiSafe(`${formatLeftRight('Transaksi Sah', String(recap.totalTransactions), cols)}\n`));
  parts.push(encodeAsciiSafe(`${formatLeftRight('Dibatalkan', String(recap.voidCount), cols)}\n`));
  parts.push(encodeAsciiSafe(`${formatLeftRight('Total Tiket', String(recap.totalTickets), cols)}\n`));
  parts.push(encodeAsciiSafe(`${lineDivider(cols, '-')}\n`));

  parts.push(CMD_BOLD_ON, encodeAsciiSafe('PER METODE BAYAR\n'), CMD_BOLD_OFF);
  parts.push(
    encodeAsciiSafe(
      `${formatLeftRight(`Tunai (${recap.byPayment.tunai.count})`, formatNumber(recap.byPayment.tunai.total), cols)}\n`
    )
  );
  parts.push(
    encodeAsciiSafe(
      `${formatLeftRight(`QRIS (${recap.byPayment.qris.count})`, formatNumber(recap.byPayment.qris.total), cols)}\n`
    )
  );
  parts.push(
    encodeAsciiSafe(
      `${formatLeftRight(`Transfer (${recap.byPayment.transfer.count})`, formatNumber(recap.byPayment.transfer.total), cols)}\n`
    )
  );

  parts.push(encodeAsciiSafe(`${lineDivider(cols, '-')}\n`));
  parts.push(CMD_BOLD_ON, encodeAsciiSafe('RINCIAN TIKET\n'), CMD_BOLD_OFF);
  for (const item of recap.byItem) {
    parts.push(
      encodeAsciiSafe(
        `${formatLeftRight(`${item.name} (${item.qty})`, formatNumber(item.total), cols)}\n`
      )
    );
  }

  parts.push(encodeAsciiSafe(`${lineDivider(cols, '=')}\n`));
  parts.push(CMD_BOLD_ON);
  parts.push(encodeAsciiSafe(`${formatLeftRight('TOTAL OMZET', formatRupiah(recap.totalRevenue), cols)}\n`));
  parts.push(CMD_BOLD_OFF);
  parts.push(encodeAsciiSafe(`Dicetak: ${formatDateTimeID(new Date())}\n\n`));
  parts.push(CMD_FEED_AND_CUT);

  return concatBytes(parts);
}

export function buildReceiptPlainText(tx: Transaction, settings: ClubSettings): string {
  const cols = getColsForPaper(settings.paperWidth);
  const lines: string[] = [
    settings.clubName.toUpperCase(),
    settings.clubSubtitle,
    settings.address,
    settings.phone ? `Telp/WA: ${settings.phone}` : '',
    lineDivider(cols, '='),
    formatLeftRight('No. Struk', tx.receiptNo, cols),
    formatLeftRight('Tanggal', formatDateTimeID(tx.createdAt), cols),
    formatLeftRight('Kasir', tx.cashierName || '-', cols),
    ...(tx.status === 'void' ? ['*** TRANSAKSI DIBATALKAN ***'] : []),
    lineDivider(cols, '-'),
  ].filter(Boolean);

  for (const item of tx.items) {
    lines.push(item.name);
    lines.push(formatLeftRight(`  ${item.qty} x ${formatNumber(item.price)}`, formatNumber(item.subtotal), cols));
  }

  lines.push(lineDivider(cols, '-'));
  lines.push(formatLeftRight(`Subtotal (${tx.totalQty} item)`, formatNumber(tx.subtotal), cols));
  if (tx.discount > 0) {
    lines.push(formatLeftRight('Diskon', `-${formatNumber(tx.discount)}`, cols));
  }
  lines.push(formatLeftRight('TOTAL', formatRupiah(tx.total), cols));
  lines.push(formatLeftRight('Metode', PAYMENT_LABELS[tx.paymentMethod], cols));
  lines.push(formatLeftRight('Dibayar', formatRupiah(tx.amountPaid), cols));
  if (tx.paymentMethod === 'tunai') {
    lines.push(formatLeftRight('Kembali', formatRupiah(tx.changeAmount), cols));
  }
  if (tx.note) {
    lines.push(lineDivider(cols, '-'));
    lines.push(`Catatan: ${tx.note}`);
  }
  if (tx.status === 'void' && tx.voidReason) {
    lines.push(`Alasan Batal: ${tx.voidReason}`);
  }
  lines.push(lineDivider(cols, '='));
  lines.push(settings.footerNote);

  return lines.join('\n');
}

export function buildRawBtIntentUrl(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  const base64 = btoa(binary);
  return `rawbt:base64,${base64}`;
}

export async function connectBluetoothPrinter(
  onDisconnected: () => void
): Promise<PrinterConnectionState> {
  const nav = navigator as NavigatorWithBluetooth;
  if (!nav.bluetooth) {
    throw new Error(
      'Browser ini belum mendukung Web Bluetooth. Gunakan Google Chrome di Android, atau gunakan tombol RawBT / Cetak Browser.'
    );
  }

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: KNOWN_PRINTER_SERVICES,
  });

  if (!device.gatt) {
    throw new Error('Perangkat Bluetooth tidak mendukung koneksi GATT (BLE). Gunakan mode RawBT untuk printer Classic.');
  }

  device.addEventListener('gattserverdisconnected', onDisconnected);
  const server = await device.gatt.connect();

  let writeChar: MinimalBluetoothCharacteristic | null = null;

  // Try known thermal printer services first
  for (const uuid of KNOWN_PRINTER_SERVICES) {
    try {
      const svc = await server.getPrimaryService(uuid);
      const chars = await svc.getCharacteristics();
      const found = chars.find(
        (c) => c.properties.writeWithoutResponse || c.properties.write
      );
      if (found) {
        writeChar = found;
        break;
      }
    } catch {
      // Service not advertised on this printer, keep scanning
    }
  }

  // Fallback: enumerate all primary services
  if (!writeChar) {
    try {
      const services = await server.getPrimaryServices();
      for (const svc of services) {
        const chars = await svc.getCharacteristics();
        const found = chars.find(
          (c) => c.properties.writeWithoutResponse || c.properties.write
        );
        if (found) {
          writeChar = found;
          break;
        }
      }
    } catch {
      // Ignore enumeration errors
    }
  }

  if (!writeChar) {
    server.disconnect();
    throw new Error(
      'Karakteristik cetak tidak ditemukan. Pastikan printer mendukung BLE ESC/POS atau gunakan tombol RawBT.'
    );
  }

  return {
    device,
    characteristic: writeChar,
    deviceName: device.name || 'Printer Thermal BLE',
    connected: true,
  };
}

export async function writeEscPosToPrinter(
  connection: PrinterConnectionState,
  bytes: Uint8Array
): Promise<void> {
  if (!connection.connected || !connection.characteristic) {
    throw new Error('Printer Bluetooth belum terhubung.');
  }

  const char = connection.characteristic;
  // Conservative 100-byte chunk size works reliably across budget portable thermal printers
  const chunkSize = 100;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.slice(offset, Math.min(offset + chunkSize, bytes.length));
    if (char.properties.writeWithoutResponse && typeof char.writeValueWithoutResponse === 'function') {
      await char.writeValueWithoutResponse(chunk);
    } else {
      await char.writeValue(chunk);
    }
    // Small pacing delay prevents buffer overflow on compact 58mm printers
    await new Promise((r) => setTimeout(r, 25));
  }
}

export function disconnectBluetoothPrinter(connection: PrinterConnectionState): void {
  try {
    if (connection.device?.gatt?.connected) {
      connection.device.gatt.disconnect();
    }
  } catch {
    // Ignore disconnect errors
  }
}
