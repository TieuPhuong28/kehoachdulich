// Ảnh bìa của chuyến đi: một biểu tượng trên nền màu chuyển.
export interface Cover {
  id: string;
  emoji: string;
  label: string;
  from: string;
  to: string;
  /** Ảnh thật (data URL), nếu người dùng chọn */
  photo?: string;
}

// Tông dịu theo bảng màu Dotted Detour (DESIGN.md)
export const COVERS: Cover[] = [
  { id: 'pine', emoji: '🌲', label: 'Rừng thông', from: '#2f7a68', to: '#7cc9b6' },
  { id: 'sea', emoji: '🌊', label: 'Biển', from: '#2e5f7e', to: '#7fb6d4' },
  { id: 'lantern', emoji: '🏮', label: 'Phố cổ', from: '#a8423a', to: '#e3857c' },
  { id: 'mountain', emoji: '⛰️', label: 'Núi', from: '#4f6b3a', to: '#a9c48a' },
  { id: 'island', emoji: '🏝️', label: 'Đảo', from: '#2e6f80', to: '#8fd0dc' },
  { id: 'city', emoji: '🏙️', label: 'Thành phố', from: '#4b6270', to: '#a4b5bd' },
  { id: 'temple', emoji: '🛕', label: 'Chùa, di tích', from: '#8a6414', to: '#efc265' },
  { id: 'food', emoji: '🍜', label: 'Ăn uống', from: '#b4552c', to: '#f0a77a' },
  { id: 'family', emoji: '👨‍👩‍👧', label: 'Gia đình', from: '#6c5590', to: '#c2b2db' },
];

/** Chuyến đi chưa chọn bìa thì lấy một bìa cố định theo id. */
export function coverOf(trip: { id: string; cover?: string; coverPhoto?: string }): Cover {
  let base = COVERS.find((c) => c.id === trip.cover);
  if (!base) {
    let h = 0;
    for (const ch of trip.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    base = COVERS[h % COVERS.length];
  }
  // Có ảnh thật: ẩn biểu tượng, nền là ảnh
  return trip.coverPhoto ? { ...base, emoji: '', photo: trip.coverPhoto } : base;
}

/** Nền của bìa. Ảnh thật thì phủ một lớp tối nhẹ ở dưới để chữ trắng vẫn đọc được */
export const coverStyle = (c: Cover) =>
  c.photo
    ? {
        background: `linear-gradient(180deg, rgb(0 0 0 / 0%) 35%, rgb(0 0 0 / 55%)), url("${c.photo}") center / cover no-repeat, ${c.from}`,
      }
    : { background: `linear-gradient(135deg, ${c.from}, ${c.to})` };
