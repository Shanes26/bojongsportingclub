import { useEffect, useState } from 'react';
import {
  Bluetooth,
  Check,
  Copy,
  ImageDown,
  Loader2,
  Printer,
  Share2,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildRawBtIntentUrl,
  buildReceiptEscPosBytes,
  buildReceiptPlainText,
  isAndroidDevice,
} from '../lib/thermalPrinter';
import { ClubSettings, Transaction } from '../types/pos';
import { ReceiptPaper } from './ReceiptPaper';

interface ReceiptModalProps {
  transaction: Transaction;
  settings: ClubSettings;
  logoUrl?: string | null;
  printerConnected: boolean;
  printerName: string | null;
  printing: boolean;
  onClose: () => void;
  onPrintBluetooth: (tx: Transaction) => Promise<void>;
  onConnectPrinter: () => Promise<void>;
  onDownloadPdf: (tx: Transaction) => Promise<void>;
  onDownloadImage: (tx: Transaction) => Promise<void>;
  onShareWhatsAppImage: (tx: Transaction) => Promise<void>;
  onVoidTransaction?: (txId: string, reason: string) => Promise<void>;
  primaryCtaLabel?: string;
}

export function ReceiptModal({
  transaction,
  settings,
  logoUrl,
  printerConnected,
  printerName,
  printing,
  onClose,
  onPrintBluetooth,
  onConnectPrinter,
  onDownloadPdf,
  onDownloadImage,
  onShareWhatsAppImage,
  onVoidTransaction,
  primaryCtaLabel = 'Transaksi Baru',
}: ReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const [rawBtUrl, setRawBtUrl] = useState<string>('');
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [sharingWa, setSharingWa] = useState(false);
  const [showVoidForm, setShowVoidForm] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [voiding, setVoiding] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);

  const plainText = buildReceiptPlainText(transaction, settings);
  const isAndroid = isAndroidDevice();

  useEffect(() => {
    let active = true;
    buildReceiptEscPosBytes(transaction, settings, logoUrl)
      .then((bytes) => {
        if (active) setRawBtUrl(buildRawBtIntentUrl(bytes));
      })
      .catch(() => {
        if (active) setRawBtUrl('');
      });
    return () => {
      active = false;
    };
  }, [transaction, settings, logoUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadPdf = async () => {
    setGeneratingPdf(true);
    try {
      await onDownloadPdf(transaction);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDownloadImage = async () => {
    setGeneratingImage(true);
    try {
      await onDownloadImage(transaction);
    } finally {
      setGeneratingImage(false);
    }
  };

  const handleShareWa = async () => {
    setSharingWa(true);
    try {
      await onShareWhatsAppImage(transaction);
    } finally {
      setSharingWa(false);
    }
  };

  const handleVoidSubmit = async () => {
    if (!onVoidTransaction) return;
    const clean = voidReason.trim();
    if (!clean) {
      setVoidError('Isi alasan pembatalan terlebih dahulu.');
      return;
    }
    setVoiding(true);
    setVoidError(null);
    try {
      await onVoidTransaction(transaction.id, clean);
      setShowVoidForm(false);
      setVoidReason('');
    } catch (err) {
      setVoidError(err instanceof Error ? err.message : 'Gagal membatalkan transaksi.');
    } finally {
      setVoiding(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Struk Pembayaran"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] bg-[#F4F7FA] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-xl">
        {/* Handle + Top bar */}
        <div className="bg-white border-b border-slate-200 px-5 pt-2.5 pb-3.5 shrink-0">
          <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-2.5 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#0F172A] truncate">
                {transaction.status === 'void' ? 'Struk Dibatalkan' : 'Struk Siap Cetak'}
              </h2>
              <p className="text-xs text-[#64748B] truncate tabular-nums">
                {transaction.receiptNo} · Kertas {settings.paperWidth} mm
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#475569] hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable receipt preview */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          <ReceiptPaper transaction={transaction} settings={settings} logoUrl={logoUrl} />

          {/* Void section inside scrollable body */}
          {onVoidTransaction && transaction.status === 'paid' && (
            <div className="mt-5 pt-4 border-t border-slate-200">
              {!showVoidForm ? (
                <button
                  type="button"
                  onClick={() => setShowVoidForm(true)}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-red-200 bg-white text-[#B91C1C] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Batalkan Transaksi (Void)
                </button>
              ) : (
                <div className="bg-white rounded-2xl border border-red-200 p-4 space-y-3">
                  <div className="text-sm font-semibold text-[#991B1B]">
                    Konfirmasi Pembatalan
                  </div>
                  <input
                    type="text"
                    value={voidReason}
                    onChange={(e) => setVoidReason(e.target.value)}
                    maxLength={160}
                    placeholder="Contoh: salah input jumlah tiket"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#C81E1E]/30 focus:border-[#C81E1E]"
                  />
                  {voidError && <p className="text-xs text-[#991B1B]">{voidError}</p>}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowVoidForm(false);
                        setVoidError(null);
                      }}
                      className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-sm font-medium text-[#334155] hover:bg-slate-50 cursor-pointer"
                    >
                      Kembali
                    </button>
                    <button
                      type="button"
                      disabled={voiding}
                      onClick={() => void handleVoidSubmit()}
                      className="flex-1 min-h-[44px] rounded-xl bg-[#C81E1E] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#991B1B] disabled:opacity-60 cursor-pointer"
                    >
                      {voiding && <Loader2 className="w-4 h-4 animate-spin" />}
                      Ya, Batalkan
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky action buttons at bottom of sheet */}
        <div className="bg-white border-t border-slate-200 px-4 pt-4 pb-safe-sheet space-y-2.5 shrink-0">
          {printerConnected ? (
            <button
              type="button"
              disabled={printing}
              onClick={() => void onPrintBluetooth(transaction)}
              className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#131E4F] active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
            >
              {printing ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Printer className="w-5 h-5" />
              )}
              {printing ? 'Mencetak Struk...' : `Cetak Bluetooth (${printerName || 'Printer'})`}
            </button>
          ) : (
            <button
              type="button"
              disabled={printing}
              onClick={() => void onConnectPrinter()}
              className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#131E4F] active:scale-[0.99] transition cursor-pointer"
            >
              <Bluetooth className="w-5 h-5" />
              Hubungkan Printer Bluetooth
            </button>
          )}

          <div className={`grid ${rawBtUrl ? 'grid-cols-4' : 'grid-cols-3'} gap-1.5`}>
            {rawBtUrl && (
              <a
                href={rawBtUrl}
                className="min-h-[44px] px-1.5 rounded-xl border border-slate-200 bg-white text-[#0F172A] text-xs font-medium flex items-center justify-center gap-1 hover:bg-slate-50 whitespace-nowrap"
                title={isAndroid ? 'Cetak lewat aplikasi RawBT Android' : 'Format RawBT untuk Android'}
              >
                <Smartphone className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                RawBT
              </a>
            )}
            <button
              type="button"
              disabled={generatingPdf}
              onClick={() => void handleDownloadPdf()}
              className="min-h-[44px] px-1.5 rounded-xl border border-slate-200 bg-white text-[#0F172A] text-xs font-medium flex items-center justify-center gap-1 hover:bg-slate-50 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {generatingPdf ? (
                <Loader2 className="w-3.5 h-3.5 text-[#0284C7] animate-spin shrink-0" />
              ) : (
                <Printer className="w-3.5 h-3.5 text-[#475569] shrink-0" />
              )}
              {generatingPdf ? '...' : 'PDF'}
            </button>
            <button
              type="button"
              disabled={generatingImage}
              onClick={() => void handleDownloadImage()}
              className="min-h-[44px] px-1.5 rounded-xl border border-slate-200 bg-white text-[#0F172A] text-xs font-medium flex items-center justify-center gap-1 hover:bg-slate-50 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {generatingImage ? (
                <Loader2 className="w-3.5 h-3.5 text-[#0284C7] animate-spin shrink-0" />
              ) : (
                <ImageDown className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
              )}
              {generatingImage ? '...' : 'Foto'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[44px] px-1.5 rounded-xl border border-slate-200 bg-white text-[#0F172A] text-xs font-medium flex items-center justify-center gap-1 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#475569] shrink-0" />
              )}
              {copied ? 'Disalin' : 'Salin'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={sharingWa}
              onClick={() => void handleShareWa()}
              className="min-h-[44px] px-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-emerald-100 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {sharingWa ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Share2 className="w-4 h-4 shrink-0" />
              )}
              {sharingWa ? 'Menyiapkan...' : 'Kirim WA (Foto)'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-3 rounded-xl bg-[#0284C7] text-white text-sm font-semibold flex items-center justify-center hover:bg-[#0369A1] active:scale-[0.99] transition whitespace-nowrap cursor-pointer"
            >
              {primaryCtaLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
