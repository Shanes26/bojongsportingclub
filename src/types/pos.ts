import { Timestamp } from 'firebase/firestore';

export type TicketCategory = 'tiket' | 'sewa' | 'paket';
export type PaymentMethod = 'tunai' | 'qris' | 'transfer';
export type PaperWidth = '58' | '80';
export type TransactionStatus = 'paid' | 'void';
export type AppTab = 'kasir' | 'riwayat' | 'rekap' | 'pengaturan';

// Constraints synchronized with firebase-blueprint.json
export const SCHEMA_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  CLUB_NAME_MAX: 80,
  CLUB_SUBTITLE_MAX: 100,
  ADDRESS_MAX: 200,
  PHONE_MAX: 40,
  FOOTER_NOTE_MAX: 200,
  CASHIER_NAME_MAX: 60,
  TICKET_NAME_MAX: 60,
  TICKET_DESC_MAX: 100,
  PRICE_MAX: 10000000,
  SORT_ORDER_MAX: 1000,
  RECEIPT_NO_PATTERN: /^BSC-[0-9]{8}-[0-9]{3,6}$/,
  DATE_KEY_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  MAX_ITEMS_PER_TX: 20,
  MAX_QTY_PER_ITEM: 1000,
  MAX_TOTAL_QTY: 10000,
  MAX_MONEY: 100000000,
  NOTE_MAX: 160,
  VOID_REASON_MAX: 160,
} as const;

export const CLUB_LOGO_PATH = '/assets/aistudio/e5066090-4049-4b96-8f78-de0ec5d1b667_4dba07e6.jpg';

export interface ClubSettings {
  ownerId: string;
  clubName: string;
  clubSubtitle: string;
  address: string;
  phone: string;
  footerNote: string;
  defaultCashierName: string;
  paperWidth: PaperWidth;
  printLogo: boolean;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface TicketItem {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  price: number;
  category: TicketCategory;
  active: boolean;
  sortOrder: number;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface TransactionLineItem {
  ticketId: string;
  name: string;
  price: number;
  qty: number;
  subtotal: number;
}

export interface Transaction {
  id: string;
  ownerId: string;
  receiptNo: string;
  dateKey: string;
  cashierName: string;
  items: TransactionLineItem[];
  totalQty: number;
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  changeAmount: number;
  note: string;
  status: TransactionStatus;
  voidReason: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export const DEFAULT_CLUB_SETTINGS: Omit<ClubSettings, 'ownerId' | 'createdAt' | 'updatedAt'> = {
  clubName: 'Bojong Sporting Club',
  clubSubtitle: 'Kolam Renang & Olahraga',
  address: 'Jl. Bojong Raya No. 1',
  phone: '0812-0000-0000',
  footerNote: 'Terima kasih atas kunjungan Anda. Simpan struk sebagai bukti masuk kolam.',
  defaultCashierName: 'Kasir Loket',
  paperWidth: '58',
  printLogo: true,
};

export interface DefaultTicketTemplate {
  name: string;
  description: string;
  price: number;
  category: TicketCategory;
  sortOrder: number;
}

export const DEFAULT_TICKET_TEMPLATES: DefaultTicketTemplate[] = [
  {
    name: 'Tiket Dewasa',
    description: 'Tarif masuk reguler hari biasa',
    price: 15000,
    category: 'tiket',
    sortOrder: 1,
  },
  {
    name: 'Tiket Anak-anak',
    description: 'Usia 2 sampai 12 tahun',
    price: 10000,
    category: 'tiket',
    sortOrder: 2,
  },
  {
    name: 'Tiket Weekend / Libur',
    description: 'Sabtu, Minggu & hari libur nasional',
    price: 20000,
    category: 'tiket',
    sortOrder: 3,
  },
  {
    name: 'Tiket Rombongan',
    description: 'Harga khusus sekolah atau grup',
    price: 12000,
    category: 'paket',
    sortOrder: 4,
  },
  {
    name: 'Sewa Ban Renang',
    description: 'Pemakaian selama jam berenang',
    price: 10000,
    category: 'sewa',
    sortOrder: 5,
  },
  {
    name: 'Sewa Loker',
    description: 'Penyimpanan barang pribadi',
    price: 5000,
    category: 'sewa',
    sortOrder: 6,
  },
];

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  tunai: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer',
};

export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  tiket: 'Tiket',
  sewa: 'Sewa',
  paket: 'Paket',
};
