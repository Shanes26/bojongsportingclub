import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ClubSettings,
  DEFAULT_CLUB_SETTINGS,
  DEFAULT_TICKET_TEMPLATES,
  PaymentMethod,
  SCHEMA_LIMITS,
  TicketCategory,
  TicketItem,
  Transaction,
  TransactionLineItem,
} from '../types/pos';
import { clampString, formatReceiptNo, getLocalDateKey, safeId } from '../utils/format';
import { db, handleFirestoreError, OperationType } from './firebase';

function userDocPath(userId: string): string {
  return `users/${userId}`;
}

function ticketsColPath(userId: string): string {
  return `users/${userId}/tickets`;
}

function transactionsColPath(userId: string): string {
  return `users/${userId}/transactions`;
}

export async function getOrCreateClubSettings(
  userId: string,
  fallbackDisplayName?: string | null
): Promise<ClubSettings> {
  const path = userDocPath(userId);
  const ref = doc(db, 'users', userId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as ClubSettings;
    }
    const payload = {
      ownerId: userId,
      clubName: DEFAULT_CLUB_SETTINGS.clubName,
      clubSubtitle: DEFAULT_CLUB_SETTINGS.clubSubtitle,
      address: DEFAULT_CLUB_SETTINGS.address,
      phone: DEFAULT_CLUB_SETTINGS.phone,
      footerNote: DEFAULT_CLUB_SETTINGS.footerNote,
      defaultCashierName: clampString(
        fallbackDisplayName || DEFAULT_CLUB_SETTINGS.defaultCashierName,
        SCHEMA_LIMITS.CASHIER_NAME_MAX
      ),
      paperWidth: DEFAULT_CLUB_SETTINGS.paperWidth,
      printLogo: DEFAULT_CLUB_SETTINGS.printLogo,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      ...DEFAULT_CLUB_SETTINGS,
      ownerId: userId,
      defaultCashierName: payload.defaultCashierName,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveClubSettings(
  userId: string,
  updates: Omit<ClubSettings, 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<ClubSettings> {
  const path = userDocPath(userId);
  const ref = doc(db, 'users', userId);
  const sanitized = {
    clubName: clampString(updates.clubName || 'Bojong Sporting Club', SCHEMA_LIMITS.CLUB_NAME_MAX),
    clubSubtitle: clampString(updates.clubSubtitle, SCHEMA_LIMITS.CLUB_SUBTITLE_MAX),
    address: clampString(updates.address, SCHEMA_LIMITS.ADDRESS_MAX),
    phone: clampString(updates.phone, SCHEMA_LIMITS.PHONE_MAX),
    footerNote: clampString(updates.footerNote, SCHEMA_LIMITS.FOOTER_NOTE_MAX),
    defaultCashierName: clampString(updates.defaultCashierName, SCHEMA_LIMITS.CASHIER_NAME_MAX),
    paperWidth: updates.paperWidth === '80' ? '80' : '58',
    printLogo: Boolean(updates.printLogo),
  } as const;

  try {
    await updateDoc(ref, {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
    return {
      ownerId: userId,
      ...sanitized,
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listTickets(userId: string): Promise<TicketItem[]> {
  const path = ticketsColPath(userId);
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', userId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        ...(d.data() as Omit<TicketItem, 'id'>),
        id: d.id,
      }))
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedDefaultTickets(userId: string): Promise<TicketItem[]> {
  const path = ticketsColPath(userId);
  try {
    const batch = writeBatch(db);
    const created: TicketItem[] = [];
    for (const tpl of DEFAULT_TICKET_TEMPLATES) {
      const id = safeId('tkt');
      const ref = doc(db, 'users', userId, 'tickets', id);
      const data = {
        ownerId: userId,
        name: clampString(tpl.name, SCHEMA_LIMITS.TICKET_NAME_MAX),
        description: clampString(tpl.description, SCHEMA_LIMITS.TICKET_DESC_MAX),
        price: Math.max(0, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(tpl.price))),
        category: tpl.category,
        active: true,
        sortOrder: tpl.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(ref, data);
      created.push({
        id,
        ownerId: userId,
        name: data.name,
        description: data.description,
        price: data.price,
        category: data.category,
        active: true,
        sortOrder: data.sortOrder,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }
    await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface SaveTicketInput {
  id?: string;
  name: string;
  description: string;
  price: number;
  category: TicketCategory;
  active: boolean;
  sortOrder: number;
}

export async function createTicket(userId: string, input: SaveTicketInput): Promise<TicketItem> {
  const id = safeId('tkt');
  const path = `${ticketsColPath(userId)}/${id}`;
  const cleanName = clampString(input.name, SCHEMA_LIMITS.TICKET_NAME_MAX);
  if (!cleanName) throw new Error('Nama tiket wajib diisi.');

  const cleanPrice = Math.max(0, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(input.price)));
  const cleanSort = Math.max(0, Math.min(SCHEMA_LIMITS.SORT_ORDER_MAX, Math.round(input.sortOrder)));
  const cleanDesc = clampString(input.description, SCHEMA_LIMITS.TICKET_DESC_MAX);

  try {
    const ref = doc(db, 'users', userId, 'tickets', id);
    await setDoc(ref, {
      ownerId: userId,
      name: cleanName,
      description: cleanDesc,
      price: cleanPrice,
      category: input.category,
      active: Boolean(input.active),
      sortOrder: cleanSort,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      ownerId: userId,
      name: cleanName,
      description: cleanDesc,
      price: cleanPrice,
      category: input.category,
      active: Boolean(input.active),
      sortOrder: cleanSort,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTicket(
  userId: string,
  ticketId: string,
  input: SaveTicketInput
): Promise<void> {
  const path = `${ticketsColPath(userId)}/${ticketId}`;
  const cleanName = clampString(input.name, SCHEMA_LIMITS.TICKET_NAME_MAX);
  if (!cleanName) throw new Error('Nama tiket wajib diisi.');

  const cleanPrice = Math.max(0, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(input.price)));
  const cleanSort = Math.max(0, Math.min(SCHEMA_LIMITS.SORT_ORDER_MAX, Math.round(input.sortOrder)));
  const cleanDesc = clampString(input.description, SCHEMA_LIMITS.TICKET_DESC_MAX);

  try {
    const ref = doc(db, 'users', userId, 'tickets', ticketId);
    await updateDoc(ref, {
      name: cleanName,
      description: cleanDesc,
      price: cleanPrice,
      category: input.category,
      active: Boolean(input.active),
      sortOrder: cleanSort,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTicket(userId: string, ticketId: string): Promise<void> {
  const path = `${ticketsColPath(userId)}/${ticketId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'tickets', ticketId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateTransactionInput {
  cashierName: string;
  items: TransactionLineItem[];
  discount: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  note: string;
}

export async function createPoolTransaction(
  userId: string,
  input: CreateTransactionInput
): Promise<Transaction> {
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

  if (cleanItems.length === 0) {
    throw new Error('Pilih minimal 1 tiket.');
  }

  const totalQty = cleanItems.reduce((sum, i) => sum + i.qty, 0);
  const subtotal = cleanItems.reduce((sum, i) => sum + i.subtotal, 0);
  const discount = Math.max(0, Math.min(subtotal, Math.round(input.discount || 0)));
  const total = subtotal - discount;
  const amountPaid =
    input.paymentMethod === 'tunai'
      ? Math.max(total, Math.round(input.amountPaid))
      : total;
  const changeAmount = amountPaid - total;
  const dateKey = getLocalDateKey();
  const txId = safeId('tx');
  const cashierName = clampString(input.cashierName || 'Kasir Loket', SCHEMA_LIMITS.CASHIER_NAME_MAX);
  const note = clampString(input.note || '', SCHEMA_LIMITS.NOTE_MAX);

  const txPath = `${transactionsColPath(userId)}/${txId}`;
  const counterRef = doc(db, 'users', userId, 'counters', dateKey);
  const txRef = doc(db, 'users', userId, 'transactions', txId);

  try {
    let createdReceiptNo = '';
    await runTransaction(db, async (trx) => {
      const counterSnap = await trx.get(counterRef);
      const nextSeq = counterSnap.exists() ? Number(counterSnap.data().lastSeq || 0) + 1 : 1;
      createdReceiptNo = formatReceiptNo(dateKey, nextSeq);

      if (counterSnap.exists()) {
        trx.update(counterRef, {
          lastSeq: nextSeq,
          updatedAt: serverTimestamp(),
        });
      } else {
        trx.set(counterRef, {
          ownerId: userId,
          dateKey,
          lastSeq: 1,
          updatedAt: serverTimestamp(),
        });
      }

      trx.set(txRef, {
        ownerId: userId,
        receiptNo: createdReceiptNo,
        dateKey,
        cashierName,
        items: cleanItems,
        totalQty,
        subtotal,
        discount,
        total,
        paymentMethod: input.paymentMethod,
        amountPaid,
        changeAmount,
        note,
        status: 'paid',
        voidReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    return {
      id: txId,
      ownerId: userId,
      receiptNo: createdReceiptNo,
      dateKey,
      cashierName,
      items: cleanItems,
      totalQty,
      subtotal,
      discount,
      total,
      paymentMethod: input.paymentMethod,
      amountPaid,
      changeAmount,
      note,
      status: 'paid',
      voidReason: '',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, txPath);
  }
}

export async function listTransactions(userId: string, maxDocs = 500): Promise<Transaction[]> {
  const path = transactionsColPath(userId);
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', userId),
      limit(maxDocs)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        ...(d.data() as Omit<Transaction, 'id'>),
        id: d.id,
      }))
      .sort((a, b) => {
        const ta = a.createdAt && 'toMillis' in a.createdAt ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt && 'toMillis' in b.createdAt ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listTransactionsByDate(
  userId: string,
  dateKey: string
): Promise<Transaction[]> {
  const path = transactionsColPath(userId);
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', userId),
      where('dateKey', '==', dateKey),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        ...(d.data() as Omit<Transaction, 'id'>),
        id: d.id,
      }))
      .sort((a, b) => {
        const ta = a.createdAt && 'toMillis' in a.createdAt ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt && 'toMillis' in b.createdAt ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function voidTransaction(
  userId: string,
  txId: string,
  reason: string
): Promise<void> {
  const path = `${transactionsColPath(userId)}/${txId}`;
  const cleanReason = clampString(reason, SCHEMA_LIMITS.VOID_REASON_MAX);
  if (!cleanReason) {
    throw new Error('Alasan pembatalan wajib diisi.');
  }

  try {
    await updateDoc(doc(db, 'users', userId, 'transactions', txId), {
      status: 'void',
      voidReason: cleanReason,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

const MAX_LOGO_DATA_URL_LEN = 160000;
const LOGO_DATA_URL_REGEX = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export async function getCustomLogo(userId: string): Promise<string | null> {
  const path = `users/${userId}/assets/logo`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'assets', 'logo'));
    if (!snap.exists()) return null;
    const dataUrl = snap.data().dataUrl;
    if (typeof dataUrl === 'string' && LOGO_DATA_URL_REGEX.test(dataUrl)) {
      return dataUrl;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCustomLogo(userId: string, dataUrl: string): Promise<void> {
  const path = `users/${userId}/assets/logo`;
  if (
    !dataUrl ||
    dataUrl.length < 30 ||
    dataUrl.length > MAX_LOGO_DATA_URL_LEN ||
    !LOGO_DATA_URL_REGEX.test(dataUrl)
  ) {
    throw new Error('Format atau ukuran gambar logo tidak valid.');
  }
  const ref = doc(db, 'users', userId, 'assets', 'logo');
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        dataUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: userId,
        dataUrl,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCustomLogo(userId: string): Promise<void> {
  const path = `users/${userId}/assets/logo`;
  const ref = doc(db, 'users', userId, 'assets', 'logo');
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) return;
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
