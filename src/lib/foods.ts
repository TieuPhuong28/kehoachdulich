// Món ăn gợi ý theo vùng: danh sách tự soạn, chỉ để gợi ý nhanh khi thêm vào Muốn làm.
// Muốn thêm vùng: thêm một dòng { keys, foods }. keys viết không dấu, chữ thường.

const REGIONS: { keys: string[]; foods: string[] }[] = [
  { keys: ['moc chau', 'van ho', 'son la'], foods: ['Bê chao', 'Cá suối nướng', 'Xôi nếp nương', 'Sữa chua, bánh sữa', 'Rau cải mèo', 'Thịt trâu gác bếp'] },
  { keys: ['da lat', 'lam dong'], foods: ['Bánh căn', 'Bánh tráng nướng', 'Lẩu gà lá é', 'Sữa đậu nành nóng', 'Kem bơ', 'Nem nướng'] },
  { keys: ['ha noi'], foods: ['Phở', 'Bún chả', 'Bún thang', 'Chả cá Lã Vọng', 'Cà phê trứng', 'Bánh cuốn'] },
  { keys: ['sa pa', 'sapa', 'lao cai'], foods: ['Lẩu cá hồi', 'Thắng cố', 'Cơm lam', 'Thịt lợn cắp nách', 'Rau cải mèo'] },
  { keys: ['ha giang'], foods: ['Thắng cố', 'Bánh cuốn trứng', 'Cháo ấu tẩu', 'Bánh tam giác mạch', 'Thịt trâu gác bếp'] },
  { keys: ['ninh binh'], foods: ['Thịt dê núi', 'Cơm cháy', 'Gỏi cá nhệch'] },
  { keys: ['ha long', 'quang ninh'], foods: ['Chả mực', 'Sá sùng', 'Bánh cuốn chả mực', 'Ngán'] },
  { keys: ['hai phong'], foods: ['Bánh đa cua', 'Nem cua bể', 'Bánh mì que'] },
  { keys: ['hue'], foods: ['Bún bò Huế', 'Cơm hến', 'Bánh bèo, nậm, lọc', 'Chè Huế'] },
  { keys: ['da nang'], foods: ['Mì Quảng', 'Bánh tráng cuốn thịt heo', 'Bún chả cá', 'Hải sản'] },
  { keys: ['hoi an', 'quang nam'], foods: ['Cao lầu', 'Mì Quảng', 'Cơm gà', 'Bánh mì Phượng', 'Bánh bao bánh vạc'] },
  { keys: ['quy nhon', 'binh dinh'], foods: ['Bánh xèo tôm nhảy', 'Bún chả cá', 'Bánh hỏi cháo lòng', 'Nem chợ Huyện'] },
  { keys: ['nha trang', 'khanh hoa'], foods: ['Bún chả cá', 'Nem nướng Ninh Hòa', 'Bánh căn', 'Hải sản'] },
  { keys: ['phu quoc', 'kien giang'], foods: ['Gỏi cá trích', 'Bún quậy', 'Nhum nướng', 'Hải sản'] },
  { keys: ['ho chi minh', 'sai gon'], foods: ['Cơm tấm', 'Hủ tiếu', 'Bánh mì', 'Bột chiên', 'Ốc'] },
  { keys: ['can tho', 'mien tay', 'ben tre', 'an giang', 'chau doc'], foods: ['Bánh xèo', 'Lẩu mắm', 'Bún cá', 'Hủ tiếu', 'Trái cây miệt vườn'] },
];

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

/** Gợi ý món theo tên chuyến đi và điểm đến. */
export function foodSuggestions(...texts: string[]): string[] {
  const t = plain(texts.join(' '));
  const out: string[] = [];
  for (const r of REGIONS) if (r.keys.some((k) => t.includes(k))) out.push(...r.foods);
  return [...new Set(out)];
}
