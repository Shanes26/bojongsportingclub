import { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'card' | 'subtle';
  onDismiss?: () => void;
}

export function PWAInstallButton({
  variant = 'card',
  onDismiss,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const handleAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowIOSGuide(true);
  };

  // Subtle banner/button shown in-flow only when not yet installed and actionable
  if (variant === 'subtle') {
    if (isInstalled || (!isInstallable && !isIOS)) {
      return null;
    }

    return (
      <>
        <div className="mb-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Smartphone className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span className="text-xs text-[#334155] truncate">
              Pasang <strong>BSC Kasir</strong> di layar utama HP
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleAction()}
              className="min-h-[34px] px-3 rounded-lg bg-[#1B2A6B] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#131E4F] whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Pasang
            </button>
            {onDismiss && (
              <button
                type="button"
                aria-label="Sembunyikan saran pasang"
                onClick={onDismiss}
                className="min-h-[34px] min-w-[34px] rounded-lg text-[#64748B] flex items-center justify-center hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {showIOSGuide && (
          <IOSInstallModal onClose={() => setShowIOSGuide(false)} isIOS={isIOS} />
        )}
      </>
    );
  }

  // Full card section inside SettingsView
  return (
    <>
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Pasang Aplikasi (PWA)</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {isInstalled
                ? 'Aplikasi sudah terpasang di layar utama perangkat ini.'
                : 'Akses lebih cepat langsung dari layar utama smartphone seperti aplikasi kasir.'}
            </p>
          </div>
          {isInstalled ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <Smartphone className="w-5 h-5 text-[#0284C7] shrink-0" />
          )}
        </div>

        {!isInstalled && (
          <button
            type="button"
            onClick={() => void handleAction()}
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#0284C7] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#0369A1] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {isInstallable
              ? 'Pasang di Layar Utama'
              : isIOS
                ? 'Cara Pasang di iPhone / iPad'
                : 'Cara Pasang Aplikasi'}
          </button>
        )}
      </section>

      {showIOSGuide && (
        <IOSInstallModal onClose={() => setShowIOSGuide(false)} isIOS={isIOS} />
      )}
    </>
  );
}

function IOSInstallModal({
  onClose,
  isIOS,
}: {
  onClose: () => void;
  isIOS: boolean;
}) {
  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Panduan Pasang Aplikasi"
    >
      <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl px-5 pt-5 pb-safe-sheet space-y-4 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#0F172A]">
            {isIOS ? 'Pasang di iPhone / iPad' : 'Pasang di Layar Utama'}
          </h3>
          <button
            type="button"
            aria-label="Tutup panduan"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#475569] hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isIOS ? (
          <ol className="space-y-2.5 text-sm text-[#334155] leading-relaxed list-decimal list-inside">
            <li>
              Ketuk ikon <strong>Bagikan</strong>{' '}
              <Share className="inline w-4 h-4 text-[#0284C7] -mt-0.5" /> di bilah Safari.
            </li>
            <li>
              Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama</strong>.
            </li>
            <li>
              Ketuk <strong>Tambah</strong> untuk menampilkan ikon <strong>BSC Kasir</strong>.
            </li>
          </ol>
        ) : (
          <ol className="space-y-2.5 text-sm text-[#334155] leading-relaxed list-decimal list-inside">
            <li>Buka menu titik tiga (⋮) di pojok kanan atas browser Chrome/Edge.</li>
            <li>
              Pilih <strong>Instal aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.
            </li>
            <li>Konfirmasi pemasangan agar ikon <strong>BSC Kasir</strong> muncul di HP Anda.</li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold hover:bg-[#131E4F] cursor-pointer"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
}
