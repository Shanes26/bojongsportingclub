import { Bluetooth, FileText, Loader2, LogIn, Receipt, Smartphone } from 'lucide-react';
import { ClubLogo } from './ClubLogo';

interface LoginScreenProps {
  logoUrl?: string | null;
  loading: boolean;
  error: string | null;
  onSignIn: () => void;
  onUseLocalMode: () => void;
}

export function LoginScreen({
  logoUrl,
  loading,
  error,
  onSignIn,
  onUseLocalMode,
}: LoginScreenProps) {
  return (
    <div className="min-h-screen bg-[#F4F7FA] flex flex-col justify-center items-center px-5 py-10">
      <div className="w-full max-w-md lg:max-w-4xl bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-2">
        {/* Brand Panel */}
        <div className="p-8 lg:p-10 flex flex-col items-center justify-center text-center bg-white lg:border-r lg:border-slate-100">
          <div className="w-36 h-36 sm:w-44 sm:h-44 flex items-center justify-center bg-white rounded-2xl border border-slate-100 p-2">
            <ClubLogo src={logoUrl} className="w-full h-full object-contain" />
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-[#0F172A] text-balance">
            Bojong Sporting Club
          </h1>
          <p className="mt-1.5 text-sm text-[#475569]">
            Kasir Tiket Kolam Renang
          </p>
        </div>

        {/* Sign-in Action Panel */}
        <div className="p-8 lg:p-10 flex flex-col justify-center bg-[#F8FAFC] lg:bg-white border-t border-slate-100 lg:border-t-0">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Masuk untuk mulai bertugas
          </h2>
          <p className="mt-2 text-sm text-[#475569] leading-relaxed">
            Gunakan akun Google agar data transaksi tiket, harga, dan rekap harian tersimpan aman dan bisa dibuka kembali dari smartphone lain.
          </p>

          <div className="mt-6 space-y-3 text-sm text-[#334155]">
            <div className="flex items-start gap-3">
              <Receipt className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
              <span>Pembayaran tiket cepat dengan hitung kembalian otomatis</span>
            </div>
            <div className="flex items-start gap-3">
              <Bluetooth className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
              <span>Cetak struk 58 mm / 80 mm ke printer thermal Bluetooth portable</span>
            </div>
            <div className="flex items-start gap-3">
              <FileText className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
              <span>Riwayat struk, cetak ulang, dan laporan tutup kasir harian</span>
            </div>
          </div>

          {error && (
            <div className="mt-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-[#991B1B]">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={onSignIn}
            className="mt-7 w-full min-h-[52px] px-5 py-3 rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold flex items-center justify-center gap-2.5 hover:bg-[#131E4F] active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Memproses Masuk...
              </>
            ) : (
              <>
                <LogIn className="w-5 h-5" />
                Masuk dengan Google
              </>
            )}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={onUseLocalMode}
            className="mt-2.5 w-full min-h-[48px] px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-[#1B2A6B] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-slate-50 active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
          >
            <Smartphone className="w-4 h-4" />
            Masuk Mode Lokal (Simpan di HP)
          </button>

          <p className="mt-4 text-center text-xs text-[#64748B]">
            Mode Lokal menyimpan transaksi langsung di perangkat tanpa login Google.
          </p>
        </div>
      </div>
    </div>
  );
}
