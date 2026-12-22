import { LifeBuoy, Lock, Smile, Sun, Ticket, User, Users } from 'lucide-react';
import { TicketItem } from '../types/pos';

export interface TicketColorTheme {
  id: string;
  cardClass: string;
  cardSelectedClass: string;
  iconBgClass: string;
  labelClass: string;
  priceClass: string;
  addBtnClass: string;
  addBtnIdleClass: string;
  Icon: typeof Ticket;
}

const THEMES: Record<string, TicketColorTheme> = {
  blue: {
    id: 'blue',
    cardClass: 'bg-[#EFF6FF] border-[#BFDBFE]',
    cardSelectedClass: 'bg-[#DBEAFE] border-[#2563EB] shadow-sm',
    iconBgClass: 'bg-[#DBEAFE] text-[#1D4ED8]',
    labelClass: 'text-[#1E40AF]',
    priceClass: 'text-[#1E3A8A]',
    addBtnClass: 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]',
    addBtnIdleClass: 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]',
    Icon: User,
  },
  emerald: {
    id: 'emerald',
    cardClass: 'bg-[#ECFDF5] border-[#A7F3D0]',
    cardSelectedClass: 'bg-[#D1FAE5] border-[#059669] shadow-sm',
    iconBgClass: 'bg-[#D1FAE5] text-[#047857]',
    labelClass: 'text-[#065F46]',
    priceClass: 'text-[#064E3B]',
    addBtnClass: 'bg-[#059669] text-white hover:bg-[#047857]',
    addBtnIdleClass: 'bg-[#059669] text-white hover:bg-[#047857]',
    Icon: Smile,
  },
  amber: {
    id: 'amber',
    cardClass: 'bg-[#FFFBEB] border-[#FDE68A]',
    cardSelectedClass: 'bg-[#FEF3C7] border-[#D97706] shadow-sm',
    iconBgClass: 'bg-[#FEF3C7] text-[#B45309]',
    labelClass: 'text-[#92400E]',
    priceClass: 'text-[#78350F]',
    addBtnClass: 'bg-[#D97706] text-white hover:bg-[#B45309]',
    addBtnIdleClass: 'bg-[#D97706] text-white hover:bg-[#B45309]',
    Icon: Sun,
  },
  violet: {
    id: 'violet',
    cardClass: 'bg-[#F5F3FF] border-[#DDD6FE]',
    cardSelectedClass: 'bg-[#EDE9FE] border-[#7C3AED] shadow-sm',
    iconBgClass: 'bg-[#EDE9FE] text-[#6D28D9]',
    labelClass: 'text-[#5B21B6]',
    priceClass: 'text-[#4C1D95]',
    addBtnClass: 'bg-[#7C3AED] text-white hover:bg-[#6D28D9]',
    addBtnIdleClass: 'bg-[#7C3AED] text-white hover:bg-[#6D28D9]',
    Icon: Users,
  },
  cyan: {
    id: 'cyan',
    cardClass: 'bg-[#ECFEFF] border-[#A5F3FC]',
    cardSelectedClass: 'bg-[#CFFAFE] border-[#0891B2] shadow-sm',
    iconBgClass: 'bg-[#CFFAFE] text-[#0E7490]',
    labelClass: 'text-[#155E75]',
    priceClass: 'text-[#164E63]',
    addBtnClass: 'bg-[#0891B2] text-white hover:bg-[#0E7490]',
    addBtnIdleClass: 'bg-[#0891B2] text-white hover:bg-[#0E7490]',
    Icon: LifeBuoy,
  },
  rose: {
    id: 'rose',
    cardClass: 'bg-[#FFF1F2] border-[#FECDD3]',
    cardSelectedClass: 'bg-[#FFE4E6] border-[#E11D48] shadow-sm',
    iconBgClass: 'bg-[#FFE4E6] text-[#BE123C]',
    labelClass: 'text-[#9F1239]',
    priceClass: 'text-[#881337]',
    addBtnClass: 'bg-[#E11D48] text-white hover:bg-[#BE123C]',
    addBtnIdleClass: 'bg-[#E11D48] text-white hover:bg-[#BE123C]',
    Icon: Lock,
  },
};

const PALETTE_ORDER: TicketColorTheme[] = [
  THEMES.blue,
  THEMES.emerald,
  THEMES.amber,
  THEMES.violet,
  THEMES.cyan,
  THEMES.rose,
];

export function getTicketColorTheme(ticket: Pick<TicketItem, 'name' | 'category'>, index: number): TicketColorTheme {
  const name = ticket.name.toLowerCase();

  if (name.includes('anak') || name.includes('balita') || name.includes('kecil')) {
    return THEMES.emerald;
  }
  if (name.includes('dewasa') || name.includes('reguler')) {
    return THEMES.blue;
  }
  if (name.includes('weekend') || name.includes('libur') || name.includes('minggu') || name.includes('sabtu')) {
    return THEMES.amber;
  }
  if (name.includes('rombongan') || name.includes('sekolah') || name.includes('grup') || name.includes('paket') || ticket.category === 'paket') {
    return THEMES.violet;
  }
  if (name.includes('loker') || name.includes('locker') || name.includes('kunci')) {
    return THEMES.rose;
  }
  if (name.includes('ban') || name.includes('pelampung') || name.includes('kacamata') || ticket.category === 'sewa') {
    return THEMES.cyan;
  }

  return PALETTE_ORDER[index % PALETTE_ORDER.length];
}
