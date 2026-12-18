// Loại điểm trong lịch trình: biểu tượng nhỏ cạnh tên để nhìn lịch trình nhanh hơn.
import type { Stop, StopKind } from '../data/db';

export const STOP_KINDS: { id: StopKind; icon: string; label: string }[] = [
  { id: 'food', icon: '🍜', label: 'Ăn uống' },
  { id: 'cafe', icon: '☕', label: 'Cà phê' },
  { id: 'nature', icon: '🏞️', label: 'Thiên nhiên' },
  { id: 'sight', icon: '🏛️', label: 'Tham quan' },
  { id: 'culture', icon: '🛕', label: 'Chùa, bản làng' },
  { id: 'photo', icon: '📸', label: 'Check-in' },
  { id: 'shop', icon: '🛍️', label: 'Chợ, mua sắm' },
  { id: 'stay', icon: '🛏️', label: 'Nơi ở' },
  { id: 'other', icon: '📍', label: 'Khác' },
];

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

/** Từ khoá trong tên → loại. Xét theo thứ tự, gặp cái đầu tiên thì dừng. */
const RULES: [StopKind, RegExp][] = [
  ['cafe', /\b(ca phe|cafe|coffee|tra sua|tiem tra)\b/],
  ['stay', /\b(home ?stay|khach san|hotel|resort|nha nghi|villa|bungalow|glamping)\b/],
  ['shop', /\b(cho|sieu thi|mall|trung tam thuong mai|cua hang|dac san)\b/],
  ['food', /\b(quan|nha hang|quan an|bun|pho bo|lau|nuong|banh|com|hai san|buffet|bbq|oc)\b/],
  ['culture', /\b(chua|den|nha tho|thien vien|ban|lang|tu vien|mieu)\b/],
  // Tên rõ là chỗ tham quan, xét trước thiên nhiên ("Bảo tàng Hồ Chí Minh" không phải hồ)
  ['sight', /\b(bao tang|lau dai|dinh thu|pho co|pho di bo|quang truong|khu du lich|thap|nha ga)\b/],
  ['nature', /\b(thac|doi|nui|deo|rung|ho|suoi|bien|dao|hang|dong|vinh|song|ruong|dinh|vuon|canh dong|bai)\b/],
  ['sight', /\b(cau|cong vien|ga)\b/],
  ['photo', /\b(check ?in|song ao|view|canh dong hoa)\b/],
];

export function guessKind(name: string): StopKind | undefined {
  const n = ` ${norm(name)} `;
  return RULES.find(([, re]) => re.test(n))?.[0];
}

/** Loại của điểm: người dùng chọn, không thì đoán theo tên */
export const kindOfStop = (s: Pick<Stop, 'kind' | 'name'>): StopKind => s.kind ?? guessKind(s.name) ?? 'other';
export const kindInfo = (k: StopKind) => STOP_KINDS.find((x) => x.id === k) ?? STOP_KINDS[STOP_KINDS.length - 1];
export const stopIcon = (s: Pick<Stop, 'kind' | 'name'>) => kindInfo(kindOfStop(s)).icon;
