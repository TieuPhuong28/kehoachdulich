// Chuyến mẫu cho người mới: Đà Lạt 3 ngày, bắt đầu sau 2 tuần. Xoá được như chuyến thường.
import { addPackingItems, addStop, addWish, createTrip, saveBooking, saveExpense } from '../data/repo';
import type { StopKind } from '../data/db';

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

type S = [day: number, name: string, lat: number, lng: number, time: string, stay: number, kind: StopKind, extra?: { caution?: string; foods?: string[] }];
const STOPS: S[] = [
  [0, 'Quảng trường Lâm Viên', 11.9367, 108.4452, '14:00', 60, 'sight'],
  [0, 'Hồ Xuân Hương', 11.9416, 108.4419, '15:30', 60, 'nature'],
  [0, 'Chợ đêm Đà Lạt', 11.9429, 108.4373, '19:00', 90, 'shop', { foods: ['Bánh tráng nướng', 'Sữa đậu nành'] }],
  [1, 'Đồi chè Cầu Đất', 11.8833, 108.5667, '07:30', 120, 'nature', { caution: 'Đường đèo, nên đi sớm để ngắm mây.' }],
  [1, 'Thiền viện Trúc Lâm', 11.9137, 108.4361, '11:00', 60, 'culture'],
  [1, 'Thác Datanla', 11.902, 108.4497, '14:00', 90, 'nature', { caution: 'Mang giày bám, đường xuống thác trơn.' }],
  [1, 'Cà phê Túi Mơ To', 11.9586, 108.4448, '16:30', 60, 'cafe'],
  [2, 'Ga Đà Lạt', 11.9418, 108.4555, '08:00', 45, 'sight'],
  [2, 'Vườn hoa thành phố', 11.948, 108.45, '09:30', 60, 'nature'],
];

/** Tạo chuyến mẫu, trả về id */
export async function createSampleTrip(today: string): Promise<string> {
  const startDate = addDays(today, 14);
  const id = await createTrip({
    name: 'Đà Lạt 3 ngày (chuyến mẫu)',
    destination: 'Lâm Đồng',
    startDate,
    endDate: addDays(startDate, 2),
    notes: 'Chuyến mẫu để xem thử app. Sửa thoải mái, hoặc xoá trong "Sửa" → Xoá chuyến đi.',
    cover: 'pine',
    place: { name: 'Trung tâm Đà Lạt', lat: 11.9404, lng: 108.4583 },
    people: 2,
    budget: 5_000_000,
  });
  const stopIds: string[] = [];
  for (const [day, name, lat, lng, time, stayMinutes, kind, extra] of STOPS) {
    stopIds.push(await addStop(id, day, { name, lat, lng, time, stayMinutes, kind, ...extra }));
  }
  await addWish(id, { kind: 'food', name: 'Bánh căn' });
  await addWish(id, { kind: 'food', name: 'Kem bơ' });
  await addWish(id, { kind: 'place', photo: true, name: 'Săn mây ở Cầu Đất' });
  await saveBooking(id, { kind: 'bus', title: 'Xe giường nằm đi Đà Lạt', datetime: `${startDate}T06:00`, status: 'pending' });
  await saveBooking(id, { kind: 'hotel', title: 'Homestay gần hồ Xuân Hương', datetime: startDate, endDate: addDays(startDate, 2), status: 'pending' });
  await saveExpense(id, { category: 'food', title: 'Ăn uống (ước tính)', planned: 1_800_000 });
  await saveExpense(id, { category: 'ticket', title: 'Vé thác Datanla', planned: 200_000, day: 1, stopId: stopIds[5] });
  await addPackingItems(id, [
    { name: 'Áo khoác ấm', group: 'Quần áo' },
    { name: 'Giày bám', group: 'Quần áo' },
    { name: 'Sạc dự phòng', group: 'Đồ điện' },
  ]);
  return id;
}
