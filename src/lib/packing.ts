// Nhóm đồ và các mẫu thêm nhanh cho danh sách đồ cần mang.

export const GROUPS = ['Giấy tờ', 'Quần áo', 'Đồ dùng', 'Vệ sinh cá nhân', 'Thuốc', 'Cho bé', 'Khác'] as const;

export interface Template {
  id: string;
  label: string;
  items: { name: string; group: string }[];
}

const g = (group: string, names: string[]) => names.map((name) => ({ name, group }));

export const TEMPLATES: Template[] = [
  {
    id: 'basic',
    label: 'Cơ bản',
    items: [
      ...g('Giấy tờ', ['CCCD', 'Bằng lái xe', 'Tiền mặt', 'Thẻ ngân hàng']),
      ...g('Đồ dùng', ['Điện thoại và sạc', 'Sạc dự phòng']),
      ...g('Vệ sinh cá nhân', ['Bàn chải, kem đánh răng', 'Khăn mặt']),
      ...g('Thuốc', ['Thuốc dùng hằng ngày', 'Thuốc say xe']),
    ],
  },
  {
    id: 'beach',
    label: 'Đi biển',
    items: [
      ...g('Quần áo', ['Đồ bơi', 'Mũ rộng vành', 'Dép đi biển']),
      ...g('Đồ dùng', ['Kem chống nắng', 'Kính râm', 'Túi chống nước', 'Khăn tắm']),
    ],
  },
  {
    id: 'cold',
    label: 'Đi núi, trời lạnh',
    items: [
      ...g('Quần áo', ['Áo khoác dày', 'Khăn, găng tay', 'Tất dày', 'Giày đi bộ', 'Áo mưa']),
      ...g('Vệ sinh cá nhân', ['Son dưỡng', 'Kem dưỡng da']),
    ],
  },
  {
    id: 'kids',
    label: 'Có trẻ nhỏ',
    items: g('Cho bé', [
      'Tã',
      'Sữa và bình sữa',
      'Khăn ướt',
      'Quần áo dự phòng cho bé',
      'Đồ chơi nhỏ',
      'Thuốc hạ sốt cho bé',
      'Nhiệt kế',
    ]),
  },
  {
    id: 'work',
    label: 'Công tác',
    items: [...g('Đồ dùng', ['Laptop và sạc', 'Danh thiếp']), ...g('Quần áo', ['Áo sơ mi', 'Giày tây'])],
  },
];
