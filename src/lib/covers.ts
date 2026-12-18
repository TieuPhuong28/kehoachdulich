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

export const COVERS: Cover[] = [
  { id: 'pine', emoji: '🌲', label: 'Rừng thông', from: '#0f766e', to: '#34d399' },
  { id: 'sea', emoji: '🌊', label: 'Biển', from: '#0369a1', to: '#38bdf8' },
  { id: 'lantern', emoji: '🏮', label: 'Phố cổ', from: '#be123c', to: '#fb7185' },
  { id: 'mountain', emoji: '⛰️', label: 'Núi', from: '#4d7c0f', to: '#a3e635' },
  { id: 'island', emoji: '🏝️', label: 'Đảo', from: '#0e7490', to: '#67e8f9' },
  { id: 'city', emoji: '🏙️', label: 'Thành phố', from: '#475569', to: '#94a3b8' },
  { id: 'temple', emoji: '🛕', label: 'Chùa, di tích', from: '#a16207', to: '#fbbf24' },
  { id: 'food', emoji: '🍜', label: 'Ăn uống', from: '#c2410c', to: '#fb923c' },
  { id: 'family', emoji: '👨‍👩‍👧', label: 'Gia đình', from: '#7c3aed', to: '#c4b5fd' },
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
