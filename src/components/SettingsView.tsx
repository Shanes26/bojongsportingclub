import React, { useEffect, useRef, useState } from 'react';
import {
  Bluetooth,
  ImagePlus,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { SaveTicketInput } from '../lib/firestoreService';
import { isWebBluetoothSupported } from '../lib/thermalPrinter';
import { ClubLogo } from './ClubLogo';
import { PWAInstallButton } from './PWAInstallButton';
import {
  CATEGORY_LABELS,
  ClubSettings,
  PaperWidth,
  SCHEMA_LIMITS,
  TicketCategory,
  TicketItem,
} from '../types/pos';
import { formatRupiah } from '../utils/format';
import { getTicketColorTheme } from '../utils/ticketColors';

interface SettingsViewProps {
  userEmail: string | null;
  isLocalMode?: boolean;
  settings: ClubSettings;
  customLogoUrl: string | null;
  uploadingLogo: boolean;
  tickets: TicketItem[];
  printerConnected: boolean;
  printerName: string | null;
  printing: boolean;
  onConnectPrinter: () => Promise<void>;
  onDisconnectPrinter: () => void;
  onTestPrint: () => Promise<void>;
  onSaveSettings: (updates: Omit<ClubSettings, 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUploadLogo: (file: File) => Promise<void>;
  onResetLogo: () => Promise<void>;
  onCreateTicket: (input: SaveTicketInput) => Promise<void>;
  onUpdateTicket: (id: string, input: SaveTicketInput) => Promise<void>;
  onDeleteTicket: (id: string) => Promise<void>;
  onLoadDefaultTickets: () => Promise<void>;
  loadingDefaults: boolean;
  onSignOut: () => Promise<void>;
}

export function SettingsView({
  userEmail,
  isLocalMode = false,
  settings,
  customLogoUrl,
  uploadingLogo,
  tickets,
  printerConnected,
  printerName,
  printing,
  onConnectPrinter,
  onDisconnectPrinter,
  onTestPrint,
  onSaveSettings,
  onUploadLogo,
  onResetLogo,
  onCreateTicket,
  onUpdateTicket,
  onDeleteTicket,
  onLoadDefaultTickets,
  loadingDefaults,
  onSignOut,
}: SettingsViewProps) {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState({
    clubName: settings.clubName,
    clubSubtitle: settings.clubSubtitle,
    address: settings.address,
    phone: settings.phone,
    footerNote: settings.footerNote,
    defaultCashierName: settings.defaultCashierName,
    paperWidth: settings.paperWidth as PaperWidth,
    printLogo: settings.printLogo,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const [editingTicket, setEditingTicket] = useState<TicketItem | null>(null);
  const [showTicketForm, setShowTicketForm] = useState(false);
  const [tName, setTName] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tPrice, setTPrice] = useState('');
  const [tCategory, setTCategory] = useState<TicketCategory>('tiket');
  const [tActive, setTActive] = useState(true);
  const [savingTicket, setSavingTicket] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);

  const webBtReady = isWebBluetoothSupported();

  useEffect(() => {
    setForm({
      clubName: settings.clubName,
      clubSubtitle: settings.clubSubtitle,
      address: settings.address,
      phone: settings.phone,
      footerNote: settings.footerNote,
      defaultCashierName: settings.defaultCashierName,
      paperWidth: settings.paperWidth,
      printLogo: settings.printLogo,
    });
  }, [settings]);

  const handleSaveClub = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await onSaveSettings(form);
    } finally {
      setSavingSettings(false);
    }
  };

  const openNewTicket = () => {
    setEditingTicket(null);
    setTName('');
    setTDesc('');
    setTPrice('');
    setTCategory('tiket');
    setTActive(true);
    setTicketError(null);
    setShowTicketForm(true);
  };

  const openEditTicket = (ticket: TicketItem) => {
    setEditingTicket(ticket);
    setTName(ticket.name);
    setTDesc(ticket.description);
    setTPrice(String(ticket.price));
    setTCategory(ticket.category);
    setTActive(ticket.active);
    setTicketError(null);
    setShowTicketForm(true);
  };

  const handleTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = tName.trim();
    const priceNum = parseInt(tPrice.replace(/[^\d]/g, '') || '0', 10);
    if (!cleanName) {
      setTicketError('Nama tiket wajib diisi.');
      return;
    }
    if (Number.isNaN(priceNum) || priceNum < 0) {
      setTicketError('Harga tidak valid.');
      return;
    }
    setSavingTicket(true);
    setTicketError(null);
    try {
      const payload: SaveTicketInput = {
        name: cleanName,
        description: tDesc.trim(),
        price: priceNum,
        category: tCategory,
        active: tActive,
        sortOrder: editingTicket ? editingTicket.sortOrder : tickets.length + 1,
      };
      if (editingTicket) {
        await onUpdateTicket(editingTicket.id, payload);
      } else {
        await onCreateTicket(payload);
      }
      setShowTicketForm(false);
    } catch (err) {
      setTicketError(err instanceof Error ? err.message : 'Gagal menyimpan tiket.');
    } finally {
      setSavingTicket(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      {/* Left column: Printer Bluetooth + Akun */}
      <div className="space-y-5">
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">Printer Thermal Bluetooth</h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {printerConnected
                  ? `Terhubung: ${printerName || 'Printer Thermal'}`
                  : 'Status: Belum terhubung'}
              </p>
            </div>
            <Bluetooth
              className={`w-5 h-5 shrink-0 ${
                printerConnected ? 'text-[#0284C7]' : 'text-[#94A3B8]'
              }`}
            />
          </div>

          {!webBtReady && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-xs text-amber-900 leading-relaxed">
              Browser ini belum mendukung Web Bluetooth langsung. Di smartphone Android gunakan Google Chrome untuk printer BLE, atau gunakan tombol <strong>RawBT</strong> saat mencetak struk untuk printer Bluetooth Classic.
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            {printerConnected ? (
              <>
                <button
                  type="button"
                  disabled={printing}
                  onClick={() => void onTestPrint()}
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#131E4F] disabled:opacity-60 cursor-pointer"
                >
                  {printing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                  Tes Cetak Struk
                </button>
                <button
                  type="button"
                  onClick={onDisconnectPrinter}
                  className="min-h-[46px] px-4 rounded-xl border border-slate-200 text-sm font-medium text-[#334155] hover:bg-slate-50 cursor-pointer"
                >
                  Putuskan
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void onConnectPrinter()}
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#131E4F] cursor-pointer"
              >
                <Bluetooth className="w-4 h-4" />
                Cari & Hubungkan Printer
              </button>
            )}
          </div>

          <p className="text-xs text-[#64748B] leading-relaxed">
            Kompatibel dengan printer portable 58 mm / 80 mm ESC/POS (seperti RPP02N, EPPOS, Panda, VSC, MPT-II, Gprinter, Xprinter). Untuk printer Classic non-BLE, setiap struk juga menyediakan tombol <strong>RawBT</strong>.
          </p>
        </section>

        {/* Custom Club Logo */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Logo Klub</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {customLogoUrl
                ? 'Menggunakan logo kustom yang tersimpan.'
                : 'Menggunakan logo bawaan Bojong Sporting Club.'}
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl border border-slate-200 bg-white p-1.5 flex items-center justify-center shrink-0">
              <ClubLogo src={customLogoUrl} className="w-full h-full object-contain" />
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) {
                    void onUploadLogo(file);
                  }
                }}
              />
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => logoInputRef.current?.click()}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#131E4F] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {uploadingLogo ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <ImagePlus className="w-4 h-4 shrink-0" />
                )}
                {uploadingLogo ? 'Memproses...' : 'Ganti Logo'}
              </button>

              {customLogoUrl && (
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={() => void onResetLogo()}
                  className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-[#334155] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  Pakai Logo Bawaan
                </button>
              )}
            </div>
          </div>

          <p className="text-xs text-[#64748B] leading-relaxed">
            Pilih gambar JPG, PNG, atau WebP dari galeri. Logo otomatis diperkecil dan dikompres agar hemat kuota dan tajam di header, struk Bluetooth, serta laporan PDF.
          </p>
        </section>

        {/* PWA Install Section */}
        <PWAInstallButton variant="card" />

        {/* Club Receipt Identity */}
        <form
          onSubmit={(e) => void handleSaveClub(e)}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
        >
          <h2 className="text-base font-bold text-[#0F172A]">Identitas & Format Struk</h2>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Nama Klub</label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.CLUB_NAME_MAX}
                value={form.clubName}
                onChange={(e) => setForm({ ...form, clubName: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Subjudul</label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.CLUB_SUBTITLE_MAX}
                value={form.clubSubtitle}
                onChange={(e) => setForm({ ...form, clubSubtitle: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Alamat</label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.ADDRESS_MAX}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Telepon / WA</label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.PHONE_MAX}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Nama Kasir Default</label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.CASHIER_NAME_MAX}
                  value={form.defaultCashierName}
                  onChange={(e) => setForm({ ...form, defaultCashierName: e.target.value })}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Lebar Kertas Thermal</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                {(['58', '80'] as PaperWidth[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setForm({ ...form, paperWidth: w })}
                    className={`min-h-[42px] rounded-lg text-sm font-semibold transition cursor-pointer ${
                      form.paperWidth === w
                        ? 'bg-white text-[#1B2A6B] shadow-sm'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {w} mm
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between min-h-[44px] px-1 cursor-pointer">
              <span className="text-sm text-[#0F172A]">Cetak Logo Klub di Struk</span>
              <input
                type="checkbox"
                checked={form.printLogo}
                onChange={(e) => setForm({ ...form, printLogo: e.target.checked })}
                className="w-5 h-5 accent-[#1B2A6B] rounded"
              />
            </label>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Pesan Bawah Struk</label>
              <textarea
                rows={2}
                maxLength={SCHEMA_LIMITS.FOOTER_NOTE_MAX}
                value={form.footerNote}
                onChange={(e) => setForm({ ...form, footerNote: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#0284C7] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#0369A1] disabled:opacity-60 cursor-pointer"
          >
            {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Simpan Pengaturan Struk
          </button>
        </form>

        {/* Account Section */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs text-[#64748B]">
              {isLocalMode ? 'Penyimpanan Aktif' : 'Akun Terhubung'}
            </div>
            <div className="text-sm font-semibold text-[#0F172A] truncate">
              {isLocalMode ? 'Mode Lokal (di perangkat ini)' : userEmail || 'Pengguna Google'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="min-h-[44px] px-4 rounded-xl border border-red-200 text-[#B91C1C] text-sm font-medium inline-flex items-center gap-2 hover:bg-red-50 shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {isLocalMode ? 'Kembali' : 'Keluar'}
          </button>
        </section>
      </div>

      {/* Right column: Ticket Catalog Management */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Daftar & Harga Tiket</h2>
            <p className="text-xs text-[#64748B]">{tickets.length} jenis terdaftar</p>
          </div>
          <button
            type="button"
            onClick={openNewTicket}
            className="min-h-[44px] px-4 rounded-xl bg-[#1B2A6B] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#131E4F] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah
          </button>
        </div>

        {tickets.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-[#64748B]">Belum ada jenis tiket.</p>
            <button
              type="button"
              disabled={loadingDefaults}
              onClick={() => void onLoadDefaultTickets()}
              className="min-h-[44px] px-5 rounded-xl bg-[#0284C7] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loadingDefaults && <Loader2 className="w-4 h-4 animate-spin" />}
              Muat Daftar Tiket Standar
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {tickets.map((ticket, index) => {
              const theme = getTicketColorTheme(ticket, index);
              const Icon = theme.Icon;
              return (
                <div
                  key={ticket.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      ticket.active ? theme.iconBgClass : 'bg-slate-100 text-slate-400'
                    }`}
                    aria-hidden="true"
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-sm font-semibold truncate ${
                          ticket.active ? 'text-[#0F172A]' : 'text-[#94A3B8]'
                        }`}
                      >
                        {ticket.name}
                      </span>
                      {!ticket.active && (
                        <span className="text-xs text-[#94A3B8] shrink-0">Nonaktif</span>
                      )}
                    </div>
                    <div className="text-xs text-[#64748B] tabular-nums">
                      {CATEGORY_LABELS[ticket.category]}
                      <span aria-hidden="true"> · </span>
                      <span className={`font-mono font-semibold ${ticket.active ? theme.priceClass : 'text-[#94A3B8]'}`}>
                        {formatRupiah(ticket.price)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Ubah ${ticket.name}`}
                      onClick={() => openEditTicket(ticket)}
                      className="min-h-[44px] min-w-[44px] rounded-xl text-[#475569] flex items-center justify-center hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus ${ticket.name}`}
                      onClick={() => void onDeleteTicket(ticket.id)}
                      className="min-h-[44px] min-w-[44px] rounded-xl text-[#B91C1C] flex items-center justify-center hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Ticket Form Modal */}
      {showTicketForm && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Form Tiket"
        >
          <form
            onSubmit={(e) => void handleTicketSubmit(e)}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl px-5 pt-5 pb-safe-sheet space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A]">
                {editingTicket ? 'Ubah Tiket' : 'Tambah Tiket Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowTicketForm(false)}
                aria-label="Tutup form"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#475569] hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Nama Tiket</label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.TICKET_NAME_MAX}
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="Contoh: Tiket Dewasa"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Keterangan Singkat</label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.TICKET_DESC_MAX}
                  value={tDesc}
                  onChange={(e) => setTDesc(e.target.value)}
                  placeholder="Contoh: Tarif masuk reguler"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Harga (Rp)</label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    value={tPrice}
                    onChange={(e) => setTPrice(e.target.value.replace(/[^\d]/g, '').slice(0, 8))}
                    placeholder="15000"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 font-mono tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">Kategori</label>
                  <select
                    value={tCategory}
                    onChange={(e) => setTCategory(e.target.value as TicketCategory)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7]"
                  >
                    <option value="tiket">Tiket</option>
                    <option value="paket">Paket</option>
                    <option value="sewa">Sewa</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center justify-between min-h-[44px] cursor-pointer">
                <span className="text-sm text-[#0F172A]">Tampilkan di Kasir</span>
                <input
                  type="checkbox"
                  checked={tActive}
                  onChange={(e) => setTActive(e.target.checked)}
                  className="w-5 h-5 accent-[#1B2A6B]"
                />
              </label>

              {ticketError && <p className="text-xs text-[#991B1B]">{ticketError}</p>}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowTicketForm(false)}
                className="flex-1 min-h-[46px] rounded-xl border border-slate-200 text-sm font-medium text-[#334155] hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingTicket}
                className="flex-1 min-h-[46px] rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#131E4F] disabled:opacity-60 cursor-pointer"
              >
                {savingTicket && <Loader2 className="w-4 h-4 animate-spin" />}
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
