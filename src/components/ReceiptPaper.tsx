import { ClubSettings, PAYMENT_LABELS, Transaction } from '../types/pos';
import { formatDateTimeID, formatNumber, formatRupiah } from '../utils/format';
import { ClubLogo } from './ClubLogo';

interface ReceiptPaperProps {
  transaction: Transaction;
  settings: ClubSettings;
  logoUrl?: string | null;
  forPrint?: boolean;
}

export function ReceiptPaper({
  transaction,
  settings,
  logoUrl,
  forPrint = false,
}: ReceiptPaperProps) {
  const is80 = settings.paperWidth === '80';
  const widthClass = forPrint
    ? is80
      ? 'print-receipt-80'
      : 'print-receipt-58'
    : is80
      ? 'w-full max-w-[330px] text-xs'
      : 'w-full max-w-[272px] text-[11px]';

  return (
    <div
      className={`receipt-paper mx-auto bg-white text-[#111827] ${
        forPrint
          ? widthClass
          : `${widthClass} rounded-xl border border-slate-200 p-4 shadow-sm`
      }`}
    >
      {/* Header */}
      <div className="text-center pb-2.5 border-b border-dashed border-slate-400">
        {settings.printLogo && (
          <div className="flex justify-center mb-2">
            <ClubLogo
              src={logoUrl}
              grayscale
              className={is80 ? 'w-16 h-16 object-contain' : 'w-14 h-14 object-contain'}
            />
          </div>
        )}
        <div className="font-bold tracking-tight text-sm leading-tight uppercase">
          {settings.clubName}
        </div>
        {settings.clubSubtitle && (
          <div className="mt-0.5 text-[11px] text-slate-700">{settings.clubSubtitle}</div>
        )}
        {settings.address && (
          <div className="mt-0.5 text-[10px] text-slate-600 leading-snug">{settings.address}</div>
        )}
        {settings.phone && (
          <div className="mt-0.5 text-[10px] text-slate-600">Telp/WA: {settings.phone}</div>
        )}
      </div>

      {/* Meta */}
      <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 tabular-nums">
        <div className="flex justify-between gap-2">
          <span className="text-slate-600">No. Struk</span>
          <span className="font-semibold text-right">{transaction.receiptNo}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-600">Tanggal</span>
          <span className="text-right">{formatDateTimeID(transaction.createdAt)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-600">Kasir</span>
          <span className="text-right truncate max-w-[150px]">
            {transaction.cashierName || '-'}
          </span>
        </div>
        {transaction.status === 'void' && (
          <div className="mt-1.5 pt-1.5 border-t border-dotted border-slate-400 text-center font-bold text-[#991B1B]">
            *** TRANSAKSI DIBATALKAN ***
          </div>
        )}
      </div>

      {/* Items */}
      <div className="py-2.5 border-b border-dashed border-slate-400 space-y-2 tabular-nums">
        {transaction.items.map((item, idx) => (
          <div key={`${item.ticketId}-${idx}`}>
            <div className="font-medium leading-tight">{item.name}</div>
            <div className="flex justify-between text-slate-700 mt-0.5">
              <span>
                {item.qty} x {formatNumber(item.price)}
              </span>
              <span className="font-medium text-[#111827]">
                {formatNumber(item.subtotal)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Totals */}
      <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 tabular-nums">
        <div className="flex justify-between">
          <span className="text-slate-600">Subtotal ({transaction.totalQty} item)</span>
          <span>{formatNumber(transaction.subtotal)}</span>
        </div>
        {transaction.discount > 0 && (
          <div className="flex justify-between">
            <span className="text-slate-600">Diskon</span>
            <span>-{formatNumber(transaction.discount)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-sm pt-1">
          <span>TOTAL</span>
          <span>{formatRupiah(transaction.total)}</span>
        </div>
        <div className="flex justify-between pt-1">
          <span className="text-slate-600">Metode</span>
          <span>{PAYMENT_LABELS[transaction.paymentMethod]}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-600">Dibayar</span>
          <span>{formatRupiah(transaction.amountPaid)}</span>
        </div>
        {transaction.paymentMethod === 'tunai' && (
          <div className="flex justify-between font-semibold">
            <span>Kembali</span>
            <span>{formatRupiah(transaction.changeAmount)}</span>
          </div>
        )}
      </div>

      {/* Optional Note & Void Reason */}
      {(transaction.note || (transaction.status === 'void' && transaction.voidReason)) && (
        <div className="py-2 border-b border-dashed border-slate-400 space-y-1 text-[10px]">
          {transaction.note && (
            <div>
              <span className="font-semibold">Catatan: </span>
              <span>{transaction.note}</span>
            </div>
          )}
          {transaction.status === 'void' && transaction.voidReason && (
            <div className="text-[#991B1B]">
              <span className="font-semibold">Alasan Batal: </span>
              <span>{transaction.voidReason}</span>
            </div>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="pt-2.5 text-center text-[10px] text-slate-600 leading-relaxed">
        {settings.footerNote}
      </div>
    </div>
  );
}
