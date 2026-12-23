import {
  ClubSettings,
  DEFAULT_CLUB_SETTINGS,
  DEFAULT_TICKET_TEMPLATES,
  SCHEMA_LIMITS,
  TicketItem,
  Transaction,
} from '../types/pos';
import { clampString, formatReceiptNo, getLocalDateKey, safeId } from '../utils/format';
import { CreateTransactionInput, SaveTicketInput } from './firestoreService';

const KEY_MODE = 'bsc_local_mode_v1';
const KEY_SETTINGS = 'bsc_local_settings_v1';
const KEY_TICKETS = 'bsc_local_tickets_v1';
const KEY_TXS = 'bsc_local_transactions_v1';
const KEY_COUNTER_PREFIX = 'bsc_local_counter_v1_';
const KEY_LOGO = 'bsc_local_logo_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota or private mode fallback
  }
}

function reviveDates<T extends { createdAt?: unknown; updatedAt?: unknown }>(item: T): T {
  const c = item.createdAt;
  const u = item.updatedAt;
  return {
    ...item,
    createdAt: typeof c === 'string' || typeof c === 'number' ? new Date(c) : c,
    updatedAt: typeof u === 'string' || typeof u === 'number' ? new Date(u) : u,
  };
}

export function isLocalModeEnabled(): boolean {
  try {
    return window.localStorage.getItem(KEY_MODE) === '1';
  } catch {
    return false;
  }
}

export function setLocalModeEnabled(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(KEY_MODE, '1');
    } else {
      window.localStorage.removeItem(KEY_MODE);
    }
  } catch {
    // Ignore storage errors
  }
}

export function localGetOrCreateSettings(): ClubSettings {
  const existing = readJson<ClubSettings | null>(KEY_SETTINGS, null);
  if (existing) return reviveDates(existing);
  const created: ClubSettings = {
    ownerId: 'local',
    ...DEFAULT_CLUB_SETTINGS,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  writeJson(KEY_SETTINGS, created);
  return created;
}

export function localSaveSettings(
  updates: Omit<ClubSettings, 'ownerId' | 'createdAt' | 'updatedAt'>
): ClubSettings {
  const saved: ClubSettings = {
    ownerId: 'local',
    clubName: clampString(updates.clubName || 'Bojong Sporting Club', SCHEMA_LIMITS.CLUB_NAME_MAX),
    clubSubtitle: clampString(updates.clubSubtitle, SCHEMA_LIMITS.CLUB_SUBTITLE_MAX),
    address: clampString(updates.address, SCHEMA_LIMITS.ADDRESS_MAX),
    phone: clampString(updates.phone, SCHEMA_LIMITS.PHONE_MAX),
    footerNote: clampString(updates.footerNote, SCHEMA_LIMITS.FOOTER_NOTE_MAX),
    defaultCashierName: clampString(updates.defaultCashierName, SCHEMA_LIMITS.CASHIER_NAME_MAX),
    paperWidth: updates.paperWidth === '80' ? '80' : '58',
    printLogo: Boolean(updates.printLogo),
    updatedAt: new Date(),
  };
  writeJson(KEY_SETTINGS, saved);
  return saved;
}

export function localListTickets(): TicketItem[] {
  const items = readJson<TicketItem[]>(KEY_TICKETS, []).map(reviveDates);
  return items.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

export function localSeedDefaultTickets(): TicketItem[] {
  const current = localListTickets();
  const now = new Date();
  const created: TicketItem[] = DEFAULT_TICKET_TEMPLATES.map((tpl) => ({
    id: safeId('tkt'),
    ownerId: 'local',
    name: clampString(tpl.name, SCHEMA_LIMITS.TICKET_NAME_MAX),
    description: clampString(tpl.description, SCHEMA_LIMITS.TICKET_DESC_MAX),
    price: Math.max(0, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(tpl.price))),
    category: tpl.category,
    active: true,
    sortOrder: tpl.sortOrder,
    createdAt: now,
    updatedAt: now,
  }));
  const merged = [...current, ...created].sort((a, b) => a.sortOrder - b.sortOrder);
  writeJson(KEY_TICKETS, merged);
  return created;
}

export function localCreateTicket(input: SaveTicketInput): TicketItem {
  const cleanName = clampString(input.name, SCHEMA_LIMITS.TICKET_NAME_MAX);
  if (!cleanName) throw new Error('Nama tiket wajib diisi.');
  const item: TicketItem = {
    id: safeId('tkt'),
    ownerId: 'local',
    name: cleanName,
    description: clampString(input.description, SCHEMA_LIMITS.TICKET_DESC_MAX),
    price: Math.max(0, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(input.price))),
    category: input.category,
    active: Boolean(input.active),
    sortOrder: Math.max(0, Math.min(SCHEMA_LIMITS.SORT_ORDER_MAX, Math.round(input.sortOrder))),
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const next = [...localListTickets(), item].sort((a, b) => a.sortOrder - b.sortOrder);
  writeJson(KEY_TICKETS, next);
  return item;
}

export function localUpdateTicket(id: string, input: SaveTicketInput): void {
  const cleanName = clampString(input.name, SCHEMA_LIMITS.TICKET_NAME_MAX);
  if (!cleanName) throw new Error('Nama tiket wajib diisi.');
  const next = localListTickets().map((t) =>
    t.id === id
      ? {
          ...t,
          name: cleanName,
          description: clampString(input.description, SCHEMA_LIMITS.TICKET_DESC_MAX),
          price: Math.max(0, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(input.price))),
          category: input.category,
          active: Boolean(input.active),
          sortOrder: Math.max(0, Math.min(SCHEMA_LIMITS.SORT_ORDER_MAX, Math.round(input.sortOrder))),
          updatedAt: new Date(),
        }
      : t
  );
  writeJson(KEY_TICKETS, next);
}

export function localDeleteTicket(id: string): void {
  const next = localListTickets().filter((t) => t.id !== id);
  writeJson(KEY_TICKETS, next);
}

export function localListTransactions(): Transaction[] {
  const items = readJson<Transaction[]>(KEY_TXS, []).map(reviveDates);
  return items.sort((a, b) => {
    const ta = a.createdAt instanceof Date ? a.createdAt.getTime() : 0;
    const tb = b.createdAt instanceof Date ? b.createdAt.getTime() : 0;
    return tb - ta;
  });
}

export function localCreateTransaction(input: CreateTransactionInput): Transaction {
  const cleanItems = input.items
    .filter((i) => i.qty >= 1)
    .slice(0, SCHEMA_LIMITS.MAX_ITEMS_PER_TX)
    .map((item) => {
      const price = Math.max(0, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(item.price)));
      const qty = Math.max(1, Math.min(SCHEMA_LIMITS.MAX_QTY_PER_ITEM, Math.round(item.qty)));
      return {
        ticketId: clampString(item.ticketId, SCHEMA_LIMITS.ID_MAX) || 'custom',
        name: clampString(item.name, SCHEMA_LIMITS.TICKET_NAME_MAX) || 'Tiket',
        price,
        qty,
        subtotal: price * qty,
      };
    });

  if (cleanItems.length === 0) throw new Error('Pilih minimal 1 tiket.');

  const totalQty = cleanItems.reduce((sum, i) => sum + i.qty, 0);
  const subtotal = cleanItems.reduce((sum, i) => sum + i.subtotal, 0);
  const discount = Math.max(0, Math.min(subtotal, Math.round(input.discount || 0)));
  const total = subtotal - discount;
  const amountPaid =
    input.paymentMethod === 'tunai' ? Math.max(total, Math.round(input.amountPaid)) : total;
  const changeAmount = amountPaid - total;
  const dateKey = getLocalDateKey();

  const counterKey = `${KEY_COUNTER_PREFIX}${dateKey}`;
  const prevSeq = Number(readJson<number>(counterKey, 0)) || 0;
  const nextSeq = prevSeq + 1;
  writeJson(counterKey, nextSeq);

  const tx: Transaction = {
    id: safeId('tx'),
    ownerId: 'local',
    receiptNo: formatReceiptNo(dateKey, nextSeq),
    dateKey,
    cashierName: clampString(input.cashierName || 'Kasir Loket', SCHEMA_LIMITS.CASHIER_NAME_MAX),
    items: cleanItems,
    totalQty,
    subtotal,
    discount,
    total,
    paymentMethod: input.paymentMethod,
    amountPaid,
    changeAmount,
    note: clampString(input.note || '', SCHEMA_LIMITS.NOTE_MAX),
    status: 'paid',
    voidReason: '',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const next = [tx, ...localListTransactions()].slice(0, 1000);
  writeJson(KEY_TXS, next);
  return tx;
}

export function localVoidTransaction(txId: string, reason: string): void {
  const cleanReason = clampString(reason, SCHEMA_LIMITS.VOID_REASON_MAX);
  if (!cleanReason) throw new Error('Alasan pembatalan wajib diisi.');
  const next = localListTransactions().map((tx) =>
    tx.id === txId
      ? { ...tx, status: 'void' as const, voidReason: cleanReason, updatedAt: new Date() }
      : tx
  );
  writeJson(KEY_TXS, next);
}

export function localGetCustomLogo(): string | null {
  try {
    const raw = window.localStorage.getItem(KEY_LOGO);
    if (raw && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function localSaveCustomLogo(dataUrl: string): void {
  try {
    window.localStorage.setItem(KEY_LOGO, dataUrl);
  } catch {
    throw new Error('Penyimpanan HP penuh. Gagal menyimpan logo lokal.');
  }
}

export function localDeleteCustomLogo(): void {
  try {
    window.localStorage.removeItem(KEY_LOGO);
  } catch {
    // Ignore storage errors
  }
}
