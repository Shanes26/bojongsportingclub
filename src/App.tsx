import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import {
  BarChart3,
  Bluetooth,
  Clock,
  Loader2,
  Settings,
  Ticket,
  WifiOff,
} from 'lucide-react';
import { CashierView } from './components/CashierView';
import { ClubLogo } from './components/ClubLogo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { LoginScreen } from './components/LoginScreen';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReceiptModal } from './components/ReceiptModal';
import { ReceiptPaper } from './components/ReceiptPaper';
import { RecapView } from './components/RecapView';
import { SettingsView } from './components/SettingsView';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { auth, googleProvider } from './lib/firebase';
import {
  createPoolTransaction,
  createTicket,
  deleteCustomLogo,
  deleteTicket,
  getCustomLogo,
  getOrCreateClubSettings,
  listTickets,
  listTransactions,
  saveClubSettings,
  saveCustomLogo,
  SaveTicketInput,
  seedDefaultTickets,
  updateTicket,
  voidTransaction,
} from './lib/firestoreService';
import {
  isLocalModeEnabled,
  localCreateTicket,
  localCreateTransaction,
  localDeleteCustomLogo,
  localDeleteTicket,
  localGetCustomLogo,
  localGetOrCreateSettings,
  localListTickets,
  localListTransactions,
  localSaveCustomLogo,
  localSaveSettings,
  localSeedDefaultTickets,
  localUpdateTicket,
  localVoidTransaction,
  setLocalModeEnabled,
} from './lib/localStore';
import {
  downloadAllReceiptsPdf,
  downloadDailyReportPdf,
  downloadReceiptPdf,
} from './lib/receiptPdf';
import {
  downloadReceiptImage,
  shareReceiptImageToWhatsApp,
} from './lib/receiptImage';
import {
  buildDailyRecapEscPosBytes,
  buildReceiptEscPosBytes,
  buildTestPrintEscPosBytes,
  connectBluetoothPrinter,
  DailyRecapPrintData,
  disconnectBluetoothPrinter,
  PrinterConnectionState,
  writeEscPosToPrinter,
} from './lib/thermalPrinter';
import {
  AppTab,
  ClubSettings,
  DEFAULT_CLUB_SETTINGS,
  PaymentMethod,
  SCHEMA_LIMITS,
  TicketItem,
  Transaction,
} from './types/pos';
import { formatRupiah } from './utils/format';
import { compressLogoImage } from './utils/imageCompress';

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: typeof Ticket }> = [
  { id: 'kasir', label: 'Kasir', icon: Ticket },
  { id: 'riwayat', label: 'Riwayat', icon: Clock },
  { id: 'rekap', label: 'Rekap', icon: BarChart3 },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
];

const EMPTY_PRINTER: PrinterConnectionState = {
  device: null,
  characteristic: null,
  deviceName: null,
  connected: false,
};

function CashierApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isLocalMode, setIsLocalMode] = useState<boolean>(() => isLocalModeEnabled());
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('kasir');
  const [dataLoading, setDataLoading] = useState(false);
  const [loadingDefaults, setLoadingDefaults] = useState(false);
  const [submittingTx, setSubmittingTx] = useState(false);

  const [settings, setSettings] = useState<ClubSettings>({
    ownerId: '',
    ...DEFAULT_CLUB_SETTINGS,
  });
  const [customLogoUrl, setCustomLogoUrl] = useState<string | null>(() =>
    isLocalModeEnabled() ? localGetCustomLogo() : null
  );
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [dismissPwaBanner, setDismissPwaBanner] = useState(() => {
    try {
      return window.sessionStorage.getItem('bsc_pwa_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const isOnline = useOnlineStatus();

  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [activeReceipt, setActiveReceipt] = useState<Transaction | null>(null);
  const [receiptMode, setReceiptMode] = useState<'new' | 'history'>('new');
  const [printTarget, setPrintTarget] = useState<Transaction | null>(null);

  const [printer, setPrinter] = useState<PrinterConnectionState>(EMPTY_PRINTER);
  const [printing, setPrinting] = useState(false);
  const printerRef = useRef<PrinterConnectionState>(EMPTY_PRINTER);

  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    setToast({ text, kind });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const formatAuthError = useCallback((err: unknown): string | null => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const msg = err instanceof Error ? err.message : '';

    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      msg.includes('popup-closed-by-user') ||
      msg.includes('cancelled-popup-request')
    ) {
      return null;
    }
    if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return `Domain "${host}" belum diizinkan untuk login Google. Tambahkan domain ini di Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
      return 'Jendela login Google diblokir oleh browser. Izinkan popup untuk situs ini lalu coba lagi.';
    }
    if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
      return 'Koneksi internet bermasalah saat mencoba login. Silakan coba lagi.';
    }
    if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
      return 'Metode login Google belum diaktifkan di Firebase Console.';
    }
    return code
      ? `Gagal masuk dengan Google (${code}). Silakan coba lagi.`
      : 'Gagal masuk dengan Google. Silakan coba lagi.';
  }, []);

  useEffect(() => {
    let active = true;
    const redirectKey = 'bsc_redirect_pending';
    const wasRedirectPending = (() => {
      try {
        return window.sessionStorage.getItem(redirectKey) === '1';
      } catch {
        return false;
      }
    })();

    const clearRedirectFlag = () => {
      try {
        window.sessionStorage.removeItem(redirectKey);
      } catch {
        // Ignore storage errors
      }
    };

    const redirectPromise = getRedirectResult(auth)
      .then((result) => {
        if (!active) return null;
        if (result?.user) {
          clearRedirectFlag();
          setUser(result.user);
          return result.user;
        }
        return null;
      })
      .catch((err: unknown) => {
        if (!active) return null;
        clearRedirectFlag();
        const formatted = formatAuthError(err);
        if (formatted) setAuthError(formatted);
        console.error('Google Redirect Sign-In error:', err);
        return null;
      });

    const unsub = onAuthStateChanged(auth, (u) => {
      if (!active) return;
      if (u) {
        clearRedirectFlag();
        setUser(u);
        setAuthReady(true);
        return;
      }
      // Wait for redirect result before falling back to login screen
      void redirectPromise.then((redirectUser) => {
        if (!active) return;
        if (redirectUser) {
          setUser(redirectUser);
        } else {
          setUser(null);
          if (wasRedirectPending) {
            clearRedirectFlag();
            setAuthError(
              'Sesi login tidak tersimpan karena browser membatasi penyimpanan lintas domain saat pengalihan halaman. Aktifkan/izinkan popup di browser untuk situs ini, lalu klik Masuk dengan Google lagi (atau gunakan browser Chrome/Safari biasa).'
            );
          }
        }
        setAuthReady(true);
      });
    });

    return () => {
      active = false;
      unsub();
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, [formatAuthError]);

  const loadWorkspaceData = useCallback(
    async (currentUser: User) => {
      setDataLoading(true);
      try {
        const clubSettings = await getOrCreateClubSettings(
          currentUser.uid,
          currentUser.displayName
        );
        setSettings(clubSettings);

        const [tktList, txList, logoData] = await Promise.all([
          listTickets(currentUser.uid),
          listTransactions(currentUser.uid, 250),
          getCustomLogo(currentUser.uid).catch(() => null),
        ]);
        setTickets(tktList);
        setTransactions(txList);
        setCustomLogoUrl(logoData);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Gagal memuat data kasir.',
          'error'
        );
      } finally {
        setDataLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!authReady) return;
    if (user) {
      if (isLocalMode) {
        setLocalModeEnabled(false);
        setIsLocalMode(false);
      }
      void loadWorkspaceData(user);
      return;
    }
    if (isLocalMode) {
      setSettings(localGetOrCreateSettings());
      setTickets(localListTickets());
      setTransactions(localListTransactions());
      setCustomLogoUrl(localGetCustomLogo());
    }
  }, [authReady, user, isLocalMode, loadWorkspaceData]);

  const handleUseLocalMode = () => {
    setLocalModeEnabled(true);
    setAuthError(null);
    setIsLocalMode(true);
    setSettings(localGetOrCreateSettings());
    setTickets(localListTickets());
    setTransactions(localListTransactions());
    setCustomLogoUrl(localGetCustomLogo());
    showToast('Masuk Mode Lokal (data disimpan di perangkat ini).');
  };

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const msg = err instanceof Error ? err.message : '';
      const isPopupBlocked =
        code === 'auth/popup-blocked' || msg.includes('popup-blocked');
      const isStandalone = (() => {
        try {
          return window.self === window.top;
        } catch {
          return false;
        }
      })();

      if (isPopupBlocked && isStandalone) {
        try {
          try {
            window.sessionStorage.setItem('bsc_redirect_pending', '1');
          } catch {
            // Ignore storage errors
          }
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr: unknown) {
          try {
            window.sessionStorage.removeItem('bsc_redirect_pending');
          } catch {
            // Ignore storage errors
          }
          setAuthError(formatAuthError(redirectErr));
          console.error('Google Redirect fallback error:', redirectErr);
          return;
        }
      }

      setAuthError(formatAuthError(err));
      console.error('Google Sign-In error:', err);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (printerRef.current.connected) {
      disconnectBluetoothPrinter(printerRef.current);
      printerRef.current = EMPTY_PRINTER;
      setPrinter(EMPTY_PRINTER);
    }
    if (isLocalMode) {
      setLocalModeEnabled(false);
      setIsLocalMode(false);
    } else {
      await signOut(auth);
    }
    setCart({});
    setTickets([]);
    setTransactions([]);
    setCustomLogoUrl(null);
    setActiveReceipt(null);
    setActiveTab('kasir');
  };

  const handleConnectPrinter = async () => {
    try {
      const conn = await connectBluetoothPrinter(() => {
        printerRef.current = EMPTY_PRINTER;
        setPrinter(EMPTY_PRINTER);
        showToast('Koneksi printer Bluetooth terputus.', 'error');
      });
      printerRef.current = conn;
      setPrinter(conn);
      showToast(`Printer terhubung: ${conn.deviceName}`);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const msg = err instanceof Error ? err.message : 'Gagal menghubungkan printer.';
      if (name === 'NotFoundError' || msg.toLowerCase().includes('cancelled')) {
        return;
      }
      showToast(msg, 'error');
    }
  };

  const handleDisconnectPrinter = () => {
    disconnectBluetoothPrinter(printerRef.current);
    printerRef.current = EMPTY_PRINTER;
    setPrinter(EMPTY_PRINTER);
    showToast('Printer diputuskan.');
  };

  const handlePrintBluetooth = async (tx: Transaction) => {
    if (!printerRef.current.connected) {
      await handleConnectPrinter();
      return;
    }
    setPrinting(true);
    try {
      const bytes = await buildReceiptEscPosBytes(tx, settings, customLogoUrl);
      await writeEscPosToPrinter(printerRef.current, bytes);
      showToast('Struk berhasil dikirim ke printer.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mencetak ke printer Bluetooth.',
        'error'
      );
    } finally {
      setPrinting(false);
    }
  };

  const handleTestPrint = async () => {
    if (!printerRef.current.connected) return;
    setPrinting(true);
    try {
      const bytes = await buildTestPrintEscPosBytes(settings, customLogoUrl);
      await writeEscPosToPrinter(printerRef.current, bytes);
      showToast('Tes cetak dikirim ke printer.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Tes cetak gagal.',
        'error'
      );
    } finally {
      setPrinting(false);
    }
  };

  const handlePrintRecap = async (recap: DailyRecapPrintData) => {
    if (!printerRef.current.connected) return;
    setPrinting(true);
    try {
      const bytes = await buildDailyRecapEscPosBytes(recap, settings);
      await writeEscPosToPrinter(printerRef.current, bytes);
      showToast('Laporan tutup kasir berhasil dicetak.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mencetak laporan.',
        'error'
      );
    } finally {
      setPrinting(false);
    }
  };

  const handleDownloadPdf = async (tx: Transaction) => {
    setPrintTarget(tx);
    try {
      const fileName = await downloadReceiptPdf(tx, settings, customLogoUrl);
      showToast(`File ${fileName} berhasil diunduh.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal membuat file PDF struk.',
        'error'
      );
    }
  };

  const handleDownloadImage = async (tx: Transaction) => {
    try {
      const fileName = await downloadReceiptImage(tx, settings, customLogoUrl);
      showToast(`Foto struk ${fileName} berhasil disimpan.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal membuat foto struk.',
        'error'
      );
    }
  };

  const handleShareWhatsAppImage = async (tx: Transaction) => {
    try {
      const result = await shareReceiptImageToWhatsApp(tx, settings, customLogoUrl);
      if (result === 'downloaded') {
        showToast(
          'Foto struk diunduh. Lampirkan foto tersebut di chat WhatsApp pelanggan.'
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menyiapkan foto struk.',
        'error'
      );
    }
  };

  const handleDownloadAllReceiptsPdf = async (dayTxs: Transaction[], dateKey: string) => {
    try {
      const fileName = await downloadAllReceiptsPdf(dayTxs, settings, dateKey, customLogoUrl);
      showToast(`${dayTxs.length} struk diunduh ke ${fileName}.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menggabungkan struk PDF.',
        'error'
      );
    }
  };

  const handleDownloadDailyReportPdf = async (
    recap: DailyRecapPrintData,
    dayTxs: Transaction[]
  ) => {
    try {
      const fileName = await downloadDailyReportPdf(recap, dayTxs, settings, customLogoUrl);
      showToast(`Laporan ${fileName} berhasil diunduh.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal membuat laporan PDF A4.',
        'error'
      );
    }
  };

  const handleUploadLogo = async (file: File) => {
    setUploadingLogo(true);
    try {
      const compressedDataUrl = await compressLogoImage(file);
      if (isLocalMode) {
        localSaveCustomLogo(compressedDataUrl);
      } else {
        if (!user) return;
        await saveCustomLogo(user.uid, compressedDataUrl);
      }
      setCustomLogoUrl(compressedDataUrl);
      showToast('Logo klub berhasil diperbarui.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengganti logo klub.',
        'error'
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleResetLogo = async () => {
    setUploadingLogo(true);
    try {
      if (isLocalMode) {
        localDeleteCustomLogo();
      } else {
        if (!user) return;
        await deleteCustomLogo(user.uid);
      }
      setCustomLogoUrl(null);
      showToast('Logo dikembalikan ke bawaan.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengembalikan logo.',
        'error'
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSetCartQty = (ticketId: string, qty: number) => {
    setCart((prev) => {
      if (qty <= 0) {
        const next = { ...prev };
        delete next[ticketId];
        return next;
      }
      return { ...prev, [ticketId]: Math.min(SCHEMA_LIMITS.MAX_QTY_PER_ITEM, qty) };
    });
  };

  const cartSummary = useMemo(() => {
    let qty = 0;
    let total = 0;
    for (const t of tickets) {
      const q = cart[t.id] || 0;
      if (t.active && q > 0) {
        qty += q;
        total += q * t.price;
      }
    }
    return { qty, total };
  }, [tickets, cart]);

  const handleLoadDefaultTickets = async () => {
    if (isLocalMode) {
      setLoadingDefaults(true);
      try {
        const created = localSeedDefaultTickets();
        setTickets((prev) =>
          [...prev, ...created].sort((a, b) => a.sortOrder - b.sortOrder)
        );
        showToast('Daftar tiket standar berhasil dimuat.');
      } finally {
        setLoadingDefaults(false);
      }
      return;
    }
    if (!user) return;
    setLoadingDefaults(true);
    try {
      const created = await seedDefaultTickets(user.uid);
      setTickets((prev) =>
        [...prev, ...created].sort((a, b) => a.sortOrder - b.sortOrder)
      );
      showToast('Daftar tiket standar berhasil dimuat.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal memuat daftar tiket.',
        'error'
      );
    } finally {
      setLoadingDefaults(false);
    }
  };

  const handleCompletePayment = async (payload: {
    discount: number;
    paymentMethod: PaymentMethod;
    amountPaid: number;
    note: string;
    cashierName: string;
  }) => {
    const items = tickets
      .filter((t) => t.active && (cart[t.id] || 0) > 0)
      .slice(0, SCHEMA_LIMITS.MAX_ITEMS_PER_TX)
      .map((t) => ({
        ticketId: t.id,
        name: t.name,
        price: t.price,
        qty: cart[t.id],
        subtotal: t.price * cart[t.id],
      }));

    if (isLocalMode) {
      setSubmittingTx(true);
      try {
        const tx = localCreateTransaction({
          cashierName: payload.cashierName,
          items,
          discount: payload.discount,
          paymentMethod: payload.paymentMethod,
          amountPaid: payload.amountPaid,
          note: payload.note,
        });
        setTransactions((prev) => [tx, ...prev]);
        setCart({});
        setCheckoutOpen(false);
        setReceiptMode('new');
        setActiveReceipt(tx);
        setPrintTarget(tx);
        showToast(`Transaksi ${tx.receiptNo} tersimpan.`);
      } finally {
        setSubmittingTx(false);
      }
      return;
    }

    if (!user) return;
    setSubmittingTx(true);
    try {
      const tx = await createPoolTransaction(user.uid, {
        cashierName: payload.cashierName,
        items,
        discount: payload.discount,
        paymentMethod: payload.paymentMethod,
        amountPaid: payload.amountPaid,
        note: payload.note,
      });
      setTransactions((prev) => [tx, ...prev]);
      setCart({});
      setCheckoutOpen(false);
      setReceiptMode('new');
      setActiveReceipt(tx);
      setPrintTarget(tx);
      showToast(`Transaksi ${tx.receiptNo} tersimpan.`);
    } finally {
      setSubmittingTx(false);
    }
  };

  const handleVoidTx = async (txId: string, reason: string) => {
    if (isLocalMode) {
      localVoidTransaction(txId, reason);
    } else {
      if (!user) return;
      await voidTransaction(user.uid, txId, reason);
    }
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.id === txId
          ? { ...tx, status: 'void', voidReason: reason, updatedAt: new Date() }
          : tx
      )
    );
    setActiveReceipt((prev) =>
      prev && prev.id === txId
        ? { ...prev, status: 'void', voidReason: reason, updatedAt: new Date() }
        : prev
    );
    showToast('Transaksi dibatalkan.');
  };

  const handleSaveSettings = async (
    updates: Omit<ClubSettings, 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    if (isLocalMode) {
      const saved = localSaveSettings(updates);
      setSettings((prev) => ({ ...prev, ...saved }));
      showToast('Pengaturan struk disimpan di perangkat ini.');
      return;
    }
    if (!user) return;
    try {
      const saved = await saveClubSettings(user.uid, updates);
      setSettings((prev) => ({ ...prev, ...saved }));
      showToast('Pengaturan struk disimpan.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.',
        'error'
      );
    }
  };

  const handleCreateTicket = async (input: SaveTicketInput) => {
    const created = isLocalMode
      ? localCreateTicket(input)
      : user
        ? await createTicket(user.uid, input)
        : null;
    if (!created) return;
    setTickets((prev) =>
      [...prev, created].sort((a, b) => a.sortOrder - b.sortOrder)
    );
    showToast('Tiket baru ditambahkan.');
  };

  const handleUpdateTicket = async (id: string, input: SaveTicketInput) => {
    if (isLocalMode) {
      localUpdateTicket(id, input);
    } else {
      if (!user) return;
      await updateTicket(user.uid, id, input);
    }
    setTickets((prev) =>
      prev
        .map((t) => (t.id === id ? { ...t, ...input } : t))
        .sort((a, b) => a.sortOrder - b.sortOrder)
    );
    showToast('Perubahan tiket disimpan.');
  };

  const handleDeleteTicket = async (id: string) => {
    if (isLocalMode) {
      localDeleteTicket(id);
    } else {
      if (!user) return;
      await deleteTicket(user.uid, id);
    }
    setTickets((prev) => prev.filter((t) => t.id !== id));
    setCart((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    showToast('Tiket dihapus.');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-[#1B2A6B]" />
      </div>
    );
  }

  if (!user && !isLocalMode) {
    return (
      <LoginScreen
        logoUrl={localGetCustomLogo()}
        loading={authLoading}
        error={authError}
        onSignIn={() => void handleSignIn()}
        onUseLocalMode={handleUseLocalMode}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#0F172A]">
      {/* Hidden thermal receipt for window.print() */}
      <div className="print-only">
        {printTarget && (
          <ReceiptPaper
            transaction={printTarget}
            settings={settings}
            logoUrl={customLogoUrl}
            forPrint
          />
        )}
      </div>

      {/* App Shell (hidden during print) */}
      <div className="no-print min-h-screen flex flex-col">
        {/* Top Bar: Compact 48px on mobile (<=15% cap with 56px bottom bar), 3-zone on desktop */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe">
          <div className="max-w-7xl mx-auto px-4 lg:px-6 h-12 lg:h-16 flex items-center justify-between gap-3 lg:gap-8">
            {/* Zone 1: Brand Title */}
            <button
              type="button"
              onClick={() => setActiveTab('kasir')}
              className="flex items-center gap-2 min-w-0 flex-1 lg:flex-initial lg:shrink-0 cursor-pointer text-left"
            >
              <ClubLogo
                src={customLogoUrl}
                className="w-8 h-8 lg:w-9 lg:h-9 object-contain shrink-0"
              />
              <span className="text-sm lg:text-base font-bold tracking-tight text-[#1B2A6B] whitespace-nowrap truncate min-w-0">
                {settings.clubName}
              </span>
            </button>

            {/* Zone 2: Desktop Navigation Links (4 concise 1-word labels) */}
            <nav
              aria-label="Navigasi utama"
              className="hidden lg:flex items-center gap-6"
            >
              {NAV_ITEMS.map(({ id, label }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`py-1.5 text-sm font-semibold border-b-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-[#1B2A6B] text-[#1B2A6B]'
                        : 'border-transparent text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Single contextual primary action */}
            <div className="flex items-center shrink-0">
              {activeTab === 'kasir' && cartSummary.qty > 0 ? (
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(true)}
                  className="lg:hidden min-h-[36px] px-3 rounded-lg bg-[#1B2A6B] text-white text-xs font-semibold font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Bayar {formatRupiah(cartSummary.total)}
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  if (printer.connected) {
                    setActiveTab('pengaturan');
                  } else {
                    void handleConnectPrinter();
                  }
                }}
                className={`${
                  activeTab === 'kasir' && cartSummary.qty > 0 ? 'hidden lg:inline-flex' : 'inline-flex'
                } min-h-[36px] lg:min-h-[40px] px-3 lg:px-4 rounded-xl text-xs font-semibold items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                  printer.connected
                    ? 'bg-[#E0F2FE] text-[#0369A1] hover:bg-[#BAE6FD]'
                    : 'bg-[#F1F5F9] text-[#1B2A6B] hover:bg-slate-200'
                }`}
              >
                <Bluetooth className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">
                  {printer.connected ? printer.deviceName || 'Printer Aktif' : 'Hubungkan Printer'}
                </span>
                <span className="sm:hidden">
                  {printer.connected ? 'Terhubung' : 'Printer'}
                </span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 lg:px-6 pt-4 pb-20 lg:py-6">
          {!isOnline && (
            <div className="mb-3 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-amber-900">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>Sedang offline — tampilan memakai data yang tersimpan.</span>
            </div>
          )}

          {!dismissPwaBanner && activeTab !== 'pengaturan' && (
            <PWAInstallButton
              variant="subtle"
              onDismiss={() => {
                setDismissPwaBanner(true);
                try {
                  window.sessionStorage.setItem('bsc_pwa_banner_dismissed', '1');
                } catch {
                  // Ignore storage errors
                }
              }}
            />
          )}

          {dataLoading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-sm text-[#475569]">
              <Loader2 className="w-6 h-6 animate-spin text-[#1B2A6B]" />
              <span>Memuat data Bojong Sporting Club...</span>
            </div>
          ) : (
            <>
              {activeTab === 'kasir' && (
                <CashierView
                  tickets={tickets}
                  settings={settings}
                  cart={cart}
                  checkoutOpen={checkoutOpen}
                  submitting={submittingTx}
                  onSetCartQty={handleSetCartQty}
                  onClearCart={() => setCart({})}
                  onOpenCheckout={() => setCheckoutOpen(true)}
                  onCloseCheckout={() => setCheckoutOpen(false)}
                  onLoadDefaultTickets={handleLoadDefaultTickets}
                  loadingDefaults={loadingDefaults}
                  onCompletePayment={handleCompletePayment}
                />
              )}

              {activeTab === 'riwayat' && (
                <HistoryView
                  transactions={transactions}
                  loading={dataLoading}
                  onRefresh={async () => {
                    if (isLocalMode) {
                      setTransactions(localListTransactions());
                      return;
                    }
                    if (!user) return;
                    setDataLoading(true);
                    try {
                      const list = await listTransactions(user.uid, 250);
                      setTransactions(list);
                    } finally {
                      setDataLoading(false);
                    }
                  }}
                  onSelectTransaction={(tx) => {
                    setReceiptMode('history');
                    setActiveReceipt(tx);
                    setPrintTarget(tx);
                  }}
                />
              )}

              {activeTab === 'rekap' && (
                <RecapView
                  transactions={transactions}
                  paperWidth={settings.paperWidth}
                  printerConnected={printer.connected}
                  printing={printing}
                  onPrintRecap={handlePrintRecap}
                  onDownloadReportPdf={handleDownloadDailyReportPdf}
                  onDownloadAllReceiptsPdf={handleDownloadAllReceiptsPdf}
                />
              )}

              {activeTab === 'pengaturan' && (
                <SettingsView
                  userEmail={user?.email || null}
                  isLocalMode={isLocalMode}
                  settings={settings}
                  customLogoUrl={customLogoUrl}
                  uploadingLogo={uploadingLogo}
                  tickets={tickets}
                  printerConnected={printer.connected}
                  printerName={printer.deviceName}
                  printing={printing}
                  onConnectPrinter={handleConnectPrinter}
                  onDisconnectPrinter={handleDisconnectPrinter}
                  onTestPrint={handleTestPrint}
                  onSaveSettings={handleSaveSettings}
                  onUploadLogo={handleUploadLogo}
                  onResetLogo={handleResetLogo}
                  onCreateTicket={handleCreateTicket}
                  onUpdateTicket={handleUpdateTicket}
                  onDeleteTicket={handleDeleteTicket}
                  onLoadDefaultTickets={handleLoadDefaultTickets}
                  loadingDefaults={loadingDefaults}
                  onSignOut={handleSignOut}
                />
              )}
            </>
          )}
        </main>

        {/* Mobile Bottom Tab Bar (56px compact = 104px total sticky chrome) */}
        <nav
          aria-label="Navigasi bawah"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        >
          <div className="grid grid-cols-4 h-14">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition cursor-pointer ${
                    active ? 'text-[#1B2A6B]' : 'text-[#64748B]'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                  <span className="whitespace-nowrap">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Receipt Preview & Print Modal */}
      {activeReceipt && (
        <ReceiptModal
          transaction={activeReceipt}
          settings={settings}
          logoUrl={customLogoUrl}
          printerConnected={printer.connected}
          printerName={printer.deviceName}
          printing={printing}
          onClose={() => setActiveReceipt(null)}
          onPrintBluetooth={handlePrintBluetooth}
          onConnectPrinter={handleConnectPrinter}
          onDownloadPdf={handleDownloadPdf}
          onDownloadImage={handleDownloadImage}
          onShareWhatsAppImage={handleShareWhatsAppImage}
          onVoidTransaction={receiptMode === 'history' ? handleVoidTx : undefined}
          primaryCtaLabel={receiptMode === 'new' ? 'Transaksi Baru' : 'Tutup'}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="no-print fixed top-16 lg:top-20 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-sm pointer-events-none">
          <div
            className={`rounded-xl px-4 py-3 text-sm font-medium shadow-lg text-center ${
              toast.kind === 'error'
                ? 'bg-[#991B1B] text-white'
                : 'bg-[#0F172A] text-white'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CashierApp />
    </ErrorBoundary>
  );
}
