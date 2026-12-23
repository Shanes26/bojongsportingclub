import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Ticket,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  ClubSettings,
  PAYMENT_LABELS,
  PaymentMethod,
  SCHEMA_LIMITS,
  TicketCategory,
  TicketItem,
  TransactionLineItem,
} from '../types/pos';
import { formatNumber, formatRupiah } from '../utils/format';
import { getTicketColorTheme } from '../utils/ticketColors';

interface CashierViewProps {
  tickets: TicketItem[];
  settings: ClubSettings;
  cart: Record<string, number>;
  checkoutOpen: boolean;
  submitting: boolean;
  onSetCartQty: (ticketId: string, qty: number) => void;
  onClearCart: () => void;
  onOpenCheckout: () => void;
  onCloseCheckout: () => void;
  onLoadDefaultTickets: () => Promise<void>;
  loadingDefaults: boolean;
  onCompletePayment: (payload: {
    discount: number;
    paymentMethod: PaymentMethod;
    amountPaid: number;
    note: string;
    cashierName: string;
  }) => Promise<void>;
}

const QUICK_CASH_AMOUNTS = [20000, 50000, 100000, 150000];

export function CashierView({
  tickets,
  settings,
  cart,
  checkoutOpen,
  submitting,
  onSetCartQty,
  onClearCart,
  onOpenCheckout,
  onCloseCheckout,
  onLoadDefaultTickets,
  loadingDefaults,
  onCompletePayment,
}: CashierViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'semua' | TicketCategory>('semua');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('tunai');
  const [cashInput, setCashInput] = useState<string>('');
  const [discountInput, setDiscountInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [cashierInput, setCashierInput] = useState<string>(settings.defaultCashierName);
  const [showExtra, setShowExtra] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const activeTickets = useMemo(
    () => tickets.filter((t) => t.active),
    [tickets]
  );

  const filteredTickets = useMemo(() => {
    if (categoryFilter === 'semua') return activeTickets;
    return activeTickets.filter((t) => t.category === categoryFilter);
  }, [activeTickets, categoryFilter]);

  const cartItems: TransactionLineItem[] = useMemo(() => {
    return activeTickets
      .filter((t) => (cart[t.id] || 0) > 0)
      .slice(0, SCHEMA_LIMITS.MAX_ITEMS_PER_TX)
      .map((t) => {
        const qty = cart[t.id];
        return {
          ticketId: t.id,
          name: t.name,
          price: t.price,
          qty,
          subtotal: t.price * qty,
        };
      });
  }, [activeTickets, cart]);

  const totalQty = cartItems.reduce((sum, item) => sum + item.qty, 0);
  const subtotal = cartItems.reduce((sum, item) => sum + item.subtotal, 0);
  const discount = Math.max(0, Math.min(subtotal, parseInt(discountInput || '0', 10) || 0));
  const total = subtotal - discount;
  const parsedCash = parseInt(cashInput.replace(/[^\d]/g, '') || '0', 10) || 0;
  const effectivePaid = paymentMethod === 'tunai' ? parsedCash : total;
  const changeAmount = effectivePaid - total;
  const canPay =
    cartItems.length > 0 &&
    !submitting &&
    (paymentMethod !== 'tunai' || parsedCash >= total);

  const handleOpenSheet = () => {
    setCheckoutError(null);
    setCashierInput(settings.defaultCashierName);
    if (!cashInput || parseInt(cashInput, 10) < total) {
      setCashInput(String(total));
    }
    onOpenCheckout();
  };

  const handleConfirmPay = async () => {
    if (cartItems.length === 0) {
      setCheckoutError('Pilih minimal 1 tiket.');
      return;
    }
    if (paymentMethod === 'tunai' && parsedCash < total) {
      setCheckoutError('Nominal uang tunai kurang dari total bayar.');
      return;
    }
    setCheckoutError(null);
    try {
      await onCompletePayment({
        discount,
        paymentMethod,
        amountPaid: paymentMethod === 'tunai' ? parsedCash : total,
        note: noteInput,
        cashierName: cashierInput.trim() || settings.defaultCashierName,
      });
      setCashInput('');
      setDiscountInput('');
      setNoteInput('');
      setShowExtra(false);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    }
  };

  const resetCheckoutExtras = () => {
    setDiscountInput('');
    setNoteInput('');
    setCashInput('');
    onClearCart();
  };

  const renderPaymentControls = (compact = false) => (
    <div className="space-y-4">
      {/* Payment method segmented buttons */}
      <div>
        <div className="text-xs font-medium text-[#475569] mb-2">Metode Pembayaran</div>
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
          {(['tunai', 'qris', 'transfer'] as PaymentMethod[]).map((method) => {
            const active = paymentMethod === method;
            return (
              <button
                key={method}
                type="button"
                onClick={() => {
                  setPaymentMethod(method);
                  setCheckoutError(null);
                  if (method === 'tunai' && (!cashInput || parseInt(cashInput, 10) < total)) {
                    setCashInput(String(total));
                  }
                }}
                className={`min-h-[44px] rounded-lg text-sm font-semibold transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#1B2A6B] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {PAYMENT_LABELS[method]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tunai input & quick buttons */}
      {paymentMethod === 'tunai' && (
        <div className="space-y-2.5">
          <label className="block text-xs font-medium text-[#475569]">
            Uang Diterima (Rp)
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={cashInput ? formatNumber(parsedCash) : ''}
            onChange={(e) => {
              const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 9);
              setCashInput(digits);
              setCheckoutError(null);
            }}
            placeholder={formatNumber(total)}
            className="w-full min-h-[50px] px-4 rounded-xl border border-slate-300 bg-white font-mono tabular-nums text-lg font-bold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
          />
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCashInput(String(total));
                setCheckoutError(null);
              }}
              className="min-h-[40px] px-2 rounded-lg border border-[#0284C7]/30 bg-[#E0F2FE] text-[#0369A1] text-xs font-semibold hover:bg-[#BAE6FD] cursor-pointer whitespace-nowrap"
            >
              Uang Pas
            </button>
            {QUICK_CASH_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => {
                  setCashInput(String(amt));
                  setCheckoutError(null);
                }}
                className="min-h-[40px] px-2 rounded-lg border border-slate-200 bg-white text-[#0F172A] text-xs font-medium font-mono tabular-nums hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                {amt / 1000}rb
              </button>
            ))}
          </div>

          {/* Live change display */}
          <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
            <span className="text-sm font-medium text-[#475569]">
              {changeAmount >= 0 ? 'Kembalian' : 'Kurang Bayar'}
            </span>
            <span
              className={`font-mono tabular-nums text-lg font-bold ${
                changeAmount >= 0 ? 'text-[#0369A1]' : 'text-[#C81E1E]'
              }`}
            >
              {formatRupiah(Math.abs(changeAmount))}
            </span>
          </div>
        </div>
      )}

      {/* Optional discount / note / cashier */}
      <div className="border-t border-slate-100 pt-2">
        <button
          type="button"
          onClick={() => setShowExtra((v) => !v)}
          className="w-full min-h-[44px] flex items-center justify-between text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
        >
          <span>Diskon, Catatan & Nama Kasir</span>
          {showExtra ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showExtra && (
          <div className="mt-2 space-y-3 pb-1">
            <div>
              <label className="block text-xs text-[#475569] mb-1">Diskon (Rp)</label>
              <input
                type="text"
                inputMode="numeric"
                value={discountInput}
                onChange={(e) =>
                  setDiscountInput(e.target.value.replace(/[^\d]/g, '').slice(0, 8))
                }
                placeholder="0"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white font-mono tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Catatan Struk</label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.NOTE_MAX}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Contoh: Rombongan SDN 1"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#475569] mb-1">Nama Kasir</label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.CASHIER_NAME_MAX}
                value={cashierInput}
                onChange={(e) => setCashierInput(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
              />
            </div>
          </div>
        )}
      </div>

      {checkoutError && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-[#991B1B]">
          {checkoutError}
        </div>
      )}

      <button
        type="button"
        disabled={!canPay}
        onClick={() => void handleConfirmPay()}
        className={`w-full ${
          compact ? 'min-h-[48px]' : 'min-h-[52px]'
        } px-5 py-3 rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#131E4F] active:scale-[0.99] transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer`}
      >
        {submitting ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Menyimpan Transaksi...
          </>
        ) : (
          `Selesaikan & Cetak Struk · ${formatRupiah(total)}`
        )}
      </button>
    </div>
  );

  // Empty ticket state
  if (activeTickets.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center max-w-lg mx-auto my-6">
        <div className="w-12 h-12 rounded-2xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center mx-auto">
          <Ticket className="w-6 h-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-[#0F172A]">Daftar tiket masih kosong</h2>
        <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
          Muat daftar harga tiket kolam renang standar agar kasir langsung siap digunakan, atau tambahkan sendiri di menu Pengaturan.
        </p>
        <button
          type="button"
          disabled={loadingDefaults}
          onClick={() => void onLoadDefaultTickets()}
          className="mt-6 w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#131E4F] disabled:opacity-60 cursor-pointer"
        >
          {loadingDefaults && <Loader2 className="w-4 h-4 animate-spin" />}
          Muat Daftar Tiket Standar
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Ticket Catalog */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-4">
        {/* Category Filter Tabs */}
        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-200/70 rounded-xl w-full min-w-0">
          {(['semua', 'tiket', 'paket', 'sewa'] as const).map((cat) => {
            const active = categoryFilter === cat;
            const label = cat === 'semua' ? 'Semua' : CATEGORY_LABELS[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[42px] px-1 sm:px-2 rounded-lg text-xs font-semibold flex items-center justify-center transition whitespace-nowrap min-w-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#1B2A6B] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Ticket Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredTickets.map((ticket, index) => {
            const qty = cart[ticket.id] || 0;
            const selected = qty > 0;
            const theme = getTicketColorTheme(ticket, index);
            const Icon = theme.Icon;
            return (
              <div
                key={ticket.id}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                  selected ? theme.cardSelectedClass : theme.cardClass
                }`}
              >
                {/* Top row: full-width icon, title & description (never squeezed by stepper) */}
                <button
                  type="button"
                  onClick={() => onSetCartQty(ticket.id, qty + 1)}
                  className="w-full text-left cursor-pointer flex items-start gap-3"
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      selected
                        ? `bg-white/90 shadow-xs ${theme.labelClass}`
                        : theme.iconBgClass
                    }`}
                    aria-hidden="true"
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={`text-[11px] font-semibold ${theme.labelClass}`}>
                      {CATEGORY_LABELS[ticket.category]}
                    </div>
                    <h3 className="mt-0.5 text-base font-bold text-[#0F172A] leading-snug">
                      {ticket.name}
                    </h3>
                    {ticket.description && (
                      <p className="mt-0.5 text-xs text-[#334155] leading-snug">
                        {ticket.description}
                      </p>
                    )}
                  </div>
                </button>

                {/* Bottom row: price on left, thumb-friendly stepper on right */}
                <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-black/8">
                  <div className={`font-mono tabular-nums text-lg font-bold whitespace-nowrap ${theme.priceClass}`}>
                    {formatRupiah(ticket.price)}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {qty > 0 ? (
                      <>
                        <button
                          type="button"
                          aria-label={`Kurangi ${ticket.name}`}
                          onClick={() => onSetCartQty(ticket.id, Math.max(0, qty - 1))}
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-slate-300 text-[#0F172A] flex items-center justify-center hover:bg-slate-50 active:scale-95 transition cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-8 text-center font-mono tabular-nums text-base font-bold text-[#0F172A]">
                          {qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Tambah ${ticket.name}`}
                          onClick={() =>
                            onSetCartQty(
                              ticket.id,
                              Math.min(SCHEMA_LIMITS.MAX_QTY_PER_ITEM, qty + 1)
                            )
                          }
                          className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center active:scale-95 transition cursor-pointer ${theme.addBtnClass}`}
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Pilih ${ticket.name}`}
                        onClick={() => onSetCartQty(ticket.id, 1)}
                        className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center active:scale-95 transition cursor-pointer ${theme.addBtnIdleClass}`}
                      >
                        <Plus className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Mobile In-Flow Checkout Card (keeps sticky chrome <= 15% of viewport!) */}
        <div className="lg:hidden pt-1">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-[#64748B]">
                  {totalQty > 0 ? `${totalQty} item dipilih` : 'Belum ada tiket dipilih'}
                </div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#0F172A]">
                  {formatRupiah(total)}
                </div>
              </div>
              <button
                type="button"
                disabled={totalQty === 0}
                onClick={handleOpenSheet}
                className="min-h-[48px] px-6 rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold hover:bg-[#131E4F] active:scale-[0.98] transition disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Lanjut Bayar
              </button>
            </div>
            {cartItems.length > 0 && (
              <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
                <div className="text-xs text-[#475569] space-y-1 tabular-nums">
                  {cartItems.map((item) => (
                    <div key={item.ticketId} className="flex justify-between gap-2">
                      <span className="truncate">
                        {item.qty}x {item.name}
                      </span>
                      <span className="font-mono shrink-0">{formatNumber(item.subtotal)}</span>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={resetCheckoutExtras}
                  className="w-full min-h-[40px] rounded-xl text-xs font-semibold text-[#B91C1C] bg-red-50/80 hover:bg-red-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Kosongkan Pesanan
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Column: Desktop Live Order & Payment Panel */}
      <aside className="hidden lg:block lg:col-span-5 xl:col-span-4 bg-white rounded-3xl border border-slate-200 p-6 sticky top-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Ringkasan Pesanan</h2>
            <p className="text-xs text-[#64748B] tabular-nums">
              {totalQty > 0 ? `${totalQty} tiket & sewa` : 'Ketuk tiket di sebelah kiri'}
            </p>
          </div>
          {totalQty > 0 && (
            <button
              type="button"
              onClick={resetCheckoutExtras}
              className="text-xs font-medium text-[#B91C1C] hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        {cartItems.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#64748B]">
            Belum ada item dalam pesanan.
          </div>
        ) : (
          <div className="py-4 space-y-4">
            <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
              {cartItems.map((item) => (
                <div
                  key={item.ticketId}
                  className="flex items-center justify-between gap-2 text-sm tabular-nums"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[#0F172A] truncate">{item.name}</div>
                    <div className="text-xs text-[#64748B]">
                      {item.qty} x {formatNumber(item.price)}
                    </div>
                  </div>
                  <div className="font-mono font-semibold text-[#0F172A] shrink-0">
                    {formatNumber(item.subtotal)}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-1 tabular-nums">
              <div className="flex justify-between text-xs text-[#64748B]">
                <span>Subtotal</span>
                <span className="font-mono">{formatRupiah(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-xs text-[#64748B]">
                  <span>Diskon</span>
                  <span className="font-mono">-{formatRupiah(discount)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-1">
                <span className="text-sm font-semibold text-[#0F172A]">Total Bayar</span>
                <span className="font-mono text-2xl font-bold text-[#1B2A6B]">
                  {formatRupiah(total)}
                </span>
              </div>
            </div>

            <div className="pt-2">{renderPaymentControls(true)}</div>
          </div>
        )}
      </aside>

      {/* Mobile Checkout Bottom Sheet */}
      {checkoutOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Pembayaran"
        >
          <div className="w-full max-h-[90vh] bg-white rounded-t-3xl flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 pt-2.5 pb-3 border-b border-slate-100 shrink-0">
              <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-2.5" />
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">Pembayaran Tiket</h2>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    {totalQty} item · Total {formatRupiah(total)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCloseCheckout}
                  aria-label="Tutup pembayaran"
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#475569] hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 pt-4 pb-safe-sheet space-y-4">
              {/* Compact summary */}
              <div className="rounded-2xl bg-[#F8FAFC] p-3.5 space-y-1.5 text-xs tabular-nums">
                {cartItems.map((item) => (
                  <div key={item.ticketId} className="flex justify-between gap-2">
                    <span className="text-[#334155] truncate">
                      {item.qty}x {item.name}
                    </span>
                    <span className="font-mono font-medium text-[#0F172A] shrink-0">
                      {formatNumber(item.subtotal)}
                    </span>
                  </div>
                ))}
                {discount > 0 && (
                  <div className="flex justify-between text-[#64748B]">
                    <span>Diskon</span>
                    <span className="font-mono">-{formatNumber(discount)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-[#1B2A6B]">
                  <span>Total</span>
                  <span className="font-mono">{formatRupiah(total)}</span>
                </div>
              </div>

              {renderPaymentControls(false)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
