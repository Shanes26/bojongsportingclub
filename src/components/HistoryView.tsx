import { useMemo, useState } from 'react';
import { ChevronRight, RefreshCw, Search } from 'lucide-react';
import { PAYMENT_LABELS, Transaction } from '../types/pos';
import {
  formatRupiah,
  formatTimeID,
  getLocalDateKey,
  getOffsetDateKey,
} from '../utils/format';

type DateRangeFilter = 'hari_ini' | 'kemarin' | '7_hari' | 'semua';

interface HistoryViewProps {
  transactions: Transaction[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onSelectTransaction: (tx: Transaction) => void;
}

export function HistoryView({
  transactions,
  loading,
  onRefresh,
  onSelectTransaction,
}: HistoryViewProps) {
  const [range, setRange] = useState<DateRangeFilter>('hari_ini');
  const [queryText, setQueryText] = useState('');

  const today = getLocalDateKey();
  const yesterday = getOffsetDateKey(-1);
  const weekAgo = getOffsetDateKey(-6);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (range === 'hari_ini' && tx.dateKey !== today) return false;
      if (range === 'kemarin' && tx.dateKey !== yesterday) return false;
      if (range === '7_hari' && tx.dateKey < weekAgo) return false;

      if (!q) return true;
      return (
        tx.receiptNo.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q) ||
        tx.cashierName.toLowerCase().includes(q) ||
        tx.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [transactions, range, queryText, today, yesterday, weekAgo]);

  const paidTotal = useMemo(
    () =>
      filtered
        .filter((tx) => tx.status === 'paid')
        .reduce((sum, tx) => sum + tx.total, 0),
    [filtered]
  );

  return (
    <div className="space-y-4">
      {/* Filter & Search Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-200/70 rounded-xl w-full sm:w-auto sm:min-w-[320px]">
          {(
            [
              ['hari_ini', 'Hari Ini'],
              ['kemarin', 'Kemarin'],
              ['7_hari', '7 Hari'],
              ['semua', 'Semua'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`min-h-[42px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center transition whitespace-nowrap cursor-pointer ${
                range === key
                  ? 'bg-white text-[#1B2A6B] shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Cari no. struk atau catatan..."
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-white text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefresh()}
            aria-label="Muat ulang riwayat"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white text-[#334155] flex items-center justify-center hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Unboxed summary line */}
      <div className="flex items-center justify-between text-xs text-[#475569] px-1 tabular-nums">
        <span>{filtered.length} transaksi ditemukan</span>
        <span>
          Total sah:{' '}
          <strong className="font-mono text-[#0F172A]">{formatRupiah(paidTotal)}</strong>
        </span>
      </div>

      {/* Transaction list */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-[#64748B]">
            Belum ada transaksi pada rentang waktu ini.
          </div>
        ) : (
          filtered.map((tx) => {
            const isVoid = tx.status === 'void';
            return (
              <button
                key={tx.id}
                type="button"
                onClick={() => onSelectTransaction(tx)}
                className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] active:bg-slate-100 transition cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                    <span className="font-mono tabular-nums truncate">{tx.receiptNo}</span>
                    {isVoid && (
                      <span className="text-xs font-semibold text-[#B91C1C] shrink-0">
                        Batal
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-[#64748B] truncate tabular-nums">
                    {tx.dateKey === today ? formatTimeID(tx.createdAt) : `${tx.dateKey} ${formatTimeID(tx.createdAt)}`}
                    <span aria-hidden="true"> · </span>
                    {tx.totalQty} item
                    <span aria-hidden="true"> · </span>
                    {PAYMENT_LABELS[tx.paymentMethod]}
                    {tx.note ? ` · ${tx.note}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-mono tabular-nums text-sm font-bold ${
                      isVoid ? 'text-[#94A3B8] line-through' : 'text-[#1B2A6B]'
                    }`}
                  >
                    {formatRupiah(tx.total)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
