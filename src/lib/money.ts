// Tiền Việt: định dạng, đọc số, nhóm chi tiêu.
import type { ExpenseCategory } from '../data/db';

export const CATEGORIES: { id: ExpenseCategory; icon: string; label: string; color: string; hint: string }[] = [
  { id: 'transport', icon: '🚗', label: 'Di chuyển', color: '#2563eb', hint: 'Xăng, vé xe, taxi' },
  { id: 'lodging', icon: '🏨', label: 'Chỗ ở', color: '#7c3aed', hint: 'Homestay 2 đêm' },
  { id: 'food', icon: '🍜', label: 'Ăn uống', color: '#ea580c', hint: 'Ăn trưa cá suối' },
  { id: 'ticket', icon: '🎟️', label: 'Vé tham quan', color: '#0d9488', hint: 'Vé cầu kính' },
  { id: 'shopping', icon: '🛍️', label: 'Mua sắm', color: '#db2777', hint: 'Đặc sản mang về' },
  { id: 'other', icon: '📦', label: 'Khác', color: '#64748b', hint: 'Gửi xe, tip…' },
];
export const categoryOf = (id: ExpenseCategory) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];

/** 1500000 → "1.500.000đ" */
export const formatVND = (n: number) => `${groupDigits(Math.round(n))}đ`;

/** 1500000 → "1.500.000" */
export function groupDigits(n: number): string {
  const sign = n < 0 ? '-' : '';
  return sign + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Tiền mỗi người, chỉ khi đi từ 2 người trở lên: "≈ 930k/người" */
export function perPersonText(total: number, people?: number): string {
  if (!people || people < 2 || total <= 0) return '';
  return `≈ ${shortVND(total / people)}/người`;
}

/** Gọn cho chỗ hẹp: 150000 → "150k", 1500000 → "1,5tr", 2000000000 → "2 tỷ" */
export function shortVND(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const dec = (x: number) => String(Math.round(x * 10) / 10).replace('.', ',');
  if (a >= 1e9) return `${sign}${dec(a / 1e9)} tỷ`;
  // Dưới 10 triệu giữ 2 chữ số lẻ để khỏi làm tròn lệch nhiều (1.950.000 → 1,95tr, không phải 2tr)
  if (a >= 1e6) return `${sign}${a < 1e7 ? String(Math.round(a / 1e4) / 100).replace('.', ',') : dec(a / 1e6)}tr`;
  if (a >= 1e3) return `${sign}${Math.round(a / 1e3)}k`;
  return `${sign}${a}đ`;
}
