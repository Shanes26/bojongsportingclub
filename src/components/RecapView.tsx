import { useMemo, useState } from 'react';
import { Download, FileDown, Files, Loader2, Printer } from 'lucide-react';
import { DailyRecapPrintData } from '../lib/thermalPrinter';
import { PAYMENT_LABELS, PaymentMethod, Transaction } from '../types/pos';
import {
  formatDateTimeID,
  formatLongDateID,
  formatRupiah,
  getLocalDateKey,
  sanitizeCsvCell,
} from '../utils/format';

interface RecapViewProps {
  transactions: Transaction[];
  paperWidth: '58' | '80';
  printerConnected: boolean;
  printing: boolean;
  onPrintRecap: (recap: DailyRecapPrintData) => Promise<void>;
  onDownloadReportPdf: (recap: DailyRecapPrintData, dayTxs: Transaction[]) => Promise<void>;
  onDownloadAllReceiptsPdf: (dayTxs: Transaction[], dateKey: string) => Promise<void>;
}

export function RecapView({
  transactions,
  paperWidth,
  printerConnected,
  printing,
  onPrintRecap,
  onDownloadReportPdf,
  onDownloadAllReceiptsPdf,
}: RecapViewProps) {
  const [selectedDate, setSelectedDate] = useState<string>(getLocalDateKey());
  const [exportingReport, setExportingReport] = useState(false);
  const [exportingAllReceipts, setExportingAllReceipts] = useState(false);

  const dayTxs = useMemo(
    () => transactions.filter((tx) => tx.dateKey === selectedDate),
    [transactions, selectedDate]
  );

  const recap: DailyRecapPrintData = useMemo(() => {
    const paid = dayTxs.filter((tx) => tx.status === 'paid');
    const voidCount = dayTxs.length - paid.length;
    const byPayment: Record<PaymentMethod, { count: number; total: number }> = {
      tunai: { count: 0, total: 0 },
      qris: { count: 0, total: 0 },
      transfer: { count: 0, total: 0 },
    };
    const itemMap = new Map<string, { name: string; qty: number; total: number }>();

    let totalRevenue = 0;
    let totalTickets = 0;

    for (const tx of paid) {
      totalRevenue += tx.total;
      totalTickets += tx.totalQty;
      byPayment[tx.paymentMethod].count += 1;
      byPayment[tx.paymentMethod].total += tx.total;

      for (const item of tx.items) {
        const existing = itemMap.get(item.name);
        if (existing) {
          existing.qty += item.qty;
          existing.total += item.subtotal;
        } else {
          itemMap.set(item.name, { name: item.name, qty: item.qty, total: item.subtotal });
        }
      }
    }

    const byItem = Array.from(itemMap.values()).sort((a, b) => b.total - a.total);

    return {
      dateKey: selectedDate,
      totalRevenue,
      totalTickets,
      totalTransactions: paid.length,
      voidCount,
      byPayment,
      byItem,
    };
  }, [dayTxs, selectedDate]);

  const handleExportCsv = () => {
    const header = [
      'No Struk',
      'Tanggal & Waktu',
      'Kasir',
      'Status',
      'Metode',
      'Total Item',
      'Subtotal',
      'Diskon',
      'Total',
      'Dibayar',
      'Kembalian',
      'Catatan',
    ];
    const rows = dayTxs.map((tx) =>
      [
        tx.receiptNo,
        formatDateTimeID(tx.createdAt),
        tx.cashierName,
        tx.status === 'paid' ? 'Sah' : 'Batal',
        PAYMENT_LABELS[tx.paymentMethod],
        tx.totalQty,
        tx.subtotal,
        tx.discount,
        tx.total,
        tx.amountPaid,
        tx.changeAmount,
        tx.note || tx.voidReason || '',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
    const csv = [header.map(sanitizeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rekap-bsc-${selectedDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const maxItemTotal = Math.max(1, ...recap.byItem.map((i) => i.total));

  return (
    <div className="space-y-5">
      {/* Date Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">Rekap Penjualan Harian</h2>
          <p className="text-xs text-[#64748B]">{formatLongDateID(selectedDate)}</p>
        </div>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
          className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-[#0F172A] font-medium focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
        />
      </div>

      {/* Primary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="col-span-2 lg:col-span-1 bg-[#1B2A6B] text-white rounded-2xl p-4">
          <div className="text-xs text-blue-100">Total Pendapatan</div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold">
            {formatRupiah(recap.totalRevenue)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-[#64748B]">Tiket & Sewa</div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#0F172A]">
            {recap.totalTickets}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-[#64748B]">Transaksi Sah</div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#0F172A]">
            {recap.totalTransactions}
          </div>
        </div>
        <div className="col-span-2 lg:col-span-1 bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-[#64748B]">Dibatalkan</div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-[#B91C1C]">
            {recap.voidCount}
          </div>
        </div>
      </div>

      {/* Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Per Payment Method */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#0F172A]">Per Metode Pembayaran</h3>
          <div className="divide-y divide-slate-100">
            {(['tunai', 'qris', 'transfer'] as PaymentMethod[]).map((method) => {
              const row = recap.byPayment[method];
              const pct =
                recap.totalRevenue > 0
                  ? Math.round((row.total / recap.totalRevenue) * 100)
                  : 0;
              return (
                <div key={method} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                  <div className="flex items-center justify-between text-sm tabular-nums">
                    <span className="font-medium text-[#0F172A]">
                      {PAYMENT_LABELS[method]}
                      <span className="text-xs text-[#64748B] ml-1.5">
                        {row.count} trx · {pct}%
                      </span>
                    </span>
                    <span className="font-mono font-bold text-[#0F172A]">
                      {formatRupiah(row.total)}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0284C7] rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Per Ticket Type */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#0F172A]">Rincian Per Jenis Tiket</h3>
          {recap.byItem.length === 0 ? (
            <p className="text-sm text-[#64748B] py-4">
              Belum ada penjualan tercatat pada tanggal ini.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recap.byItem.map((item) => {
                const widthPct = Math.round((item.total / maxItemTotal) * 100);
                return (
                  <div key={item.name} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between text-sm tabular-nums gap-2">
                      <span className="font-medium text-[#0F172A] truncate">
                        {item.name}
                        <span className="text-xs text-[#64748B] ml-1.5">
                          {item.qty} terjual
                        </span>
                      </span>
                      <span className="font-mono font-bold text-[#0F172A] shrink-0">
                        {formatRupiah(item.total)}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1B2A6B] rounded-full transition-all"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={exportingReport}
            onClick={async () => {
              setExportingReport(true);
              try {
                await onDownloadReportPdf(recap, dayTxs);
              } finally {
                setExportingReport(false);
              }
            }}
            className="min-h-[48px] px-4 rounded-xl bg-[#0284C7] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#0369A1] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {exportingReport ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <FileDown className="w-4 h-4 shrink-0" />
            )}
            {exportingReport ? 'Menyusun Laporan...' : 'Laporan Harian (PDF A4)'}
          </button>

          <button
            type="button"
            disabled={exportingAllReceipts || dayTxs.length === 0}
            onClick={async () => {
              setExportingAllReceipts(true);
              try {
                await onDownloadAllReceiptsPdf(dayTxs, selectedDate);
              } finally {
                setExportingAllReceipts(false);
              }
            }}
            className="min-h-[48px] px-4 rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#131E4F] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {exportingAllReceipts ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Files className="w-4 h-4 shrink-0" />
            )}
            {exportingAllReceipts
              ? 'Menggabungkan...'
              : `Semua Struk (PDF ${paperWidth} mm)`}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            disabled={printing || !printerConnected}
            onClick={() => void onPrintRecap(recap)}
            className="flex-1 min-h-[46px] px-4 rounded-xl border border-slate-200 bg-white text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            {printing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
            {printerConnected
              ? 'Cetak Thermal Tutup Kasir'
              : 'Hubungkan Printer untuk Cetak Thermal'}
          </button>
          <button
            type="button"
            disabled={dayTxs.length === 0}
            onClick={handleExportCsv}
            className="min-h-[46px] px-5 rounded-xl border border-slate-200 bg-white text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Unduh CSV
          </button>
        </div>
      </div>
    </div>
  );
}
