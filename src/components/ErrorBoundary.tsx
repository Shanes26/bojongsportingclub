import React from 'react';
import { RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan yang tidak terduga.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Terjadi gangguan pada aplikasi. Silakan muat ulang halaman.';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed.error?.includes('Missing or insufficient permissions')) {
          friendly = 'Akses data ditolak. Pastikan akun Google Anda sudah terverifikasi dan masuk kembali.';
        } else if (parsed.error?.includes('Quota exceeded')) {
          friendly = 'Kuota harian database tercapai. Silakan coba kembali besok.';
        }
      } catch {
        // Use default friendly copy
      }

      return (
        <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 p-6 text-center shadow-sm">
            <h1 className="text-lg font-bold text-[#0F172A]">Aplikasi Mengalami Kendala</h1>
            <p className="mt-2 text-sm text-[#475569] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1B2A6B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#131E4F] active:scale-[0.99] transition"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
