// Mọi thao tác đọc/ghi dữ liệu đi qua file này.
// Khi chuyển sang lưu trên mây, chỉ cần viết lại các hàm ở đây.
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Booking, type BookingStatus, type Expense, type ExpenseCategory, type PackingItem, type Stop, type Trip, type Wish } from './db';

export const newId = () => crypto.randomUUID();

// ---------- Đọc (tự cập nhật giao diện khi dữ liệu đổi) ----------

export const useTrips = () =>
  useLiveQuery(() => db.trips.orderBy('startDate').reverse().toArray(), []);

export const useTrip = (id: string | undefined) =>
  useLiveQuery(() => (id ? db.trips.get(id) : undefined), [id]);

export const useStops = (tripId: string | undefined) =>
  useLiveQuery(
    async () => {
      if (!tripId) return [];
      const stops = await db.stops.where('tripId').equals(tripId).toArray();
      return stops.sort((a, b) => a.day - b.day || a.order - b.order);
    },
    [tripId],
  );

/** Số điểm của từng chuyến đi */
export const useStopCounts = () =>
  useLiveQuery(async () => {
    const counts = new Map<string, number>();
    await db.stops.each((s) => counts.set(s.tripId, (counts.get(s.tripId) ?? 0) + 1));
    return counts;
  }, []);

// ---------- Chuyến đi ----------

export type TripInput = Pick<Trip, 'name' | 'destination' | 'startDate' | 'endDate' | 'notes' | 'cover' | 'place' | 'people' | 'budget' | 'coverPhoto' | 'members'>;

export async function createTrip(input: TripInput): Promise<string> {
  const now = Date.now();
  const id = newId();
  await db.trips.add({ ...input, id, createdAt: now, updatedAt: now });
  return id;
}

export async function updateTrip(id: string, input: TripInput) {
  const before = await db.trips.get(id);
  await db.transaction('rw', db.trips, db.stops, db.expenses, async () => {
    await db.trips.update(id, { ...input, updatedAt: Date.now() });
    // Nếu chuyến đi ngắn lại, dồn các điểm và khoản chi của ngày bị cắt về ngày cuối.
    const lastDay = dayCount(input.startDate, input.endDate) - 1;
    await db.stops
      .where('tripId')
      .equals(id)
      .and((s) => s.day > lastDay)
      .modify({ day: lastDay });
    await db.expenses
      .where('tripId')
      .equals(id)
      .and((e) => e.day !== undefined && e.day > lastDay)
      .modify({ day: lastDay });
    // Đổi tên người đi: các khoản "ai trả" đổi theo (so theo vị trí trong danh sách)
    const was = before?.members ?? [];
    const now = input.members ?? [];
    const renamed = new Map(was.map((m, i) => [m, now[i]] as const).filter(([a, b]) => b && a !== b));
    if (renamed.size || (was.length && !now.length)) {
      await db.expenses
        .where('tripId')
        .equals(id)
        .modify((e) => {
          if (!e.paidBy) return;
          if (!now.length) delete e.paidBy;
          else if (renamed.has(e.paidBy)) e.paidBy = renamed.get(e.paidBy);
          else if (!now.includes(e.paidBy)) delete e.paidBy;
        });
    }
  });
}

export async function deleteTrip(id: string) {
  await db.transaction('rw', [db.trips, db.stops, db.bookings, db.packingItems, db.wishes, db.expenses], async () => {
    await db.expenses.where('tripId').equals(id).delete();
    await db.wishes.where('tripId').equals(id).delete();
    await db.stops.where('tripId').equals(id).delete();
    await db.bookings.where('tripId').equals(id).delete();
    await db.packingItems.where('tripId').equals(id).delete();
    await db.trips.delete(id);
  });
}

const touchTrip = (tripId: string) => db.trips.update(tripId, { updatedAt: Date.now() });

// ---------- Điểm dừng ----------

export type StopInput = Omit<Stop, 'id' | 'tripId' | 'day' | 'order'>;

export async function addStop(tripId: string, day: number, input: StopInput) {
  return db.transaction('rw', db.stops, db.trips, async () => {
    const count = await db.stops.where({ tripId, day }).count();
    const id = newId();
    await db.stops.add({ ...input, id, tripId, day, order: count });
    await touchTrip(tripId);
    return id;
  });
}

export async function updateStop(id: string, changes: Partial<StopInput>) {
  const stop = await db.stops.get(id);
  if (!stop) return;
  await db.stops.update(id, changes);
  await touchTrip(stop.tripId);
}

export async function deleteStop(id: string) {
  const stop = await db.stops.get(id);
  if (!stop) return;
  await db.transaction('rw', [db.stops, db.trips, db.wishes, db.expenses], async () => {
    await db.stops.delete(id);
    // Khoản chi vẫn giữ, chỉ bỏ gắn với điểm
    await db.expenses.where('tripId').equals(stop.tripId).and((e) => e.stopId === id).modify({ stopId: undefined });
    // Mục Muốn làm vẫn giữ, chỉ thành "chưa xếp ngày"
    await db.wishes.where('tripId').equals(stop.tripId).and((w) => w.doneStopId === id).modify({ doneStopId: undefined });
    await renumber(stop.tripId, stop.day);
    await touchTrip(stop.tripId);
  });
}

/** Đổi chỗ với điểm liền trước (-1) hoặc liền sau (+1) trong cùng ngày. */
export async function moveStop(id: string, direction: -1 | 1) {
  const stop = await db.stops.get(id);
  if (!stop) return;
  await db.transaction('rw', db.stops, async () => {
    const list = await dayStops(stop.tripId, stop.day);
    const i = list.findIndex((s) => s.id === id);
    const j = i + direction;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    await Promise.all(list.map((s, order) => db.stops.update(s.id, { order })));
  });
}

/** Chuyển điểm sang ngày khác (thêm vào cuối ngày đó). */
export async function moveStopToDay(id: string, day: number) {
  const stop = await db.stops.get(id);
  if (!stop || stop.day === day) return;
  await db.transaction('rw', db.stops, db.expenses, async () => {
    const count = await db.stops.where({ tripId: stop.tripId, day }).count();
    await db.stops.update(id, { day, order: count });
    await renumber(stop.tripId, stop.day);
    // Khoản chi ở điểm này đi theo điểm sang ngày mới
    await db.expenses.where('tripId').equals(stop.tripId).and((e) => e.stopId === id).modify({ day });
  });
}

async function dayStops(tripId: string, day: number) {
  const list = await db.stops.where({ tripId, day }).toArray();
  return list.sort((a, b) => a.order - b.order);
}

async function renumber(tripId: string, day: number) {
  const list = await dayStops(tripId, day);
  await Promise.all(list.map((s, order) => db.stops.update(s.id, { order })));
}

/** Lưu ý trong ngày */
export async function setDayNote(tripId: string, day: number, text: string) {
  const trip = await db.trips.get(tripId);
  if (!trip) return;
  const dayNotes = { ...trip.dayNotes };
  if (text.trim()) dayNotes[day] = text.trim();
  else delete dayNotes[day];
  await db.trips.update(tripId, { dayNotes, updatedAt: Date.now() });
}

/** Ngày thứ `day` của chuyến đi, 'YYYY-MM-DD' */
export const dateOfDay = (startDate: string, day: number) =>
  new Date(Date.parse(startDate + 'T00:00:00Z') + day * 86_400_000).toISOString().slice(0, 10);

/** Hôm nay nếu đang trong chuyến, nếu không thì ngày của điểm đó trong lịch trình. */
async function achievedDate(stop?: Stop): Promise<string> {
  const today = todayISO();
  if (!stop) return today;
  const trip = await db.trips.get(stop.tripId);
  if (!trip || (today >= trip.startDate && today <= trip.endDate)) return today;
  return dateOfDay(trip.startDate, stop.day);
}

/** Bấm "Đã tới": ghi giờ tới, và đánh dấu luôn mục Muốn làm gắn với điểm này. */
export async function setVisited(stopId: string, visited: boolean) {
  const stop = await db.stops.get(stopId);
  if (!stop) return;
  const doneAt = await achievedDate(stop);
  await db.transaction('rw', db.stops, db.wishes, db.trips, async () => {
    await db.stops.update(stopId, { visitedAt: visited ? Date.now() : undefined });
    if (stop.wishId) {
      const wish = await db.wishes.get(stop.wishId);
      if (wish && visited && !wish.done) await db.wishes.update(wish.id, { done: true, doneAt, doneStopId: stopId });
      if (wish && !visited && wish.done && wish.doneStopId === stopId) {
        await db.wishes.update(wish.id, { done: false, doneAt: undefined, doneStopId: undefined });
      }
    }
    await touchTrip(stop.tripId);
  });
}

// ---------- Muốn làm ----------

export const useWishes = (tripId: string | undefined) =>
  useLiveQuery(
    async () => {
      if (!tripId) return [];
      const list = await db.wishes.where('tripId').equals(tripId).toArray();
      return list.sort((a, b) => a.order - b.order);
    },
    [tripId],
  );

export const useWish = (id: string | undefined) =>
  useLiveQuery(async () => (id ? ((await db.wishes.get(id)) ?? null) : null), [id]);

export interface WishStats {
  total: number;
  done: number;
  food: number;
  checkin: number;
  place: number;
}

export const wishStats = (list: Wish[]): WishStats => ({
  total: list.length,
  done: list.filter((w) => w.done).length,
  food: list.filter((w) => w.done && w.kind === 'food').length,
  checkin: list.filter((w) => w.done && w.kind === 'checkin').length,
  place: list.filter((w) => w.done && w.kind === 'place').length,
});

/** Thống kê Muốn làm của mọi chuyến đi, cho danh sách chuyến đi */
export const useWishStats = () =>
  useLiveQuery(async () => {
    const byTrip = new Map<string, Wish[]>();
    await db.wishes.each((w) => byTrip.set(w.tripId, [...(byTrip.get(w.tripId) ?? []), w]));
    return new Map([...byTrip].map(([id, list]) => [id, wishStats(list)]));
  }, []);

export type WishInput = Omit<Wish, 'id' | 'tripId' | 'order' | 'done' | 'doneAt' | 'doneNote' | 'doneStopId'>;

export async function addWish(tripId: string, input: WishInput) {
  const id = newId();
  await db.transaction('rw', db.wishes, db.stops, db.trips, async () => {
    const last = await db.wishes.where('tripId').equals(tripId).toArray();
    const order = Math.max(0, ...last.map((w) => w.order)) + 1;
    await db.wishes.add({ ...input, id, tripId, order, done: false });
    // Lịch trình đã có điểm trùng tên thì nối luôn, không cần "Xếp"
    if (input.kind !== 'food') await linkSameName(tripId, id, input.name);
    await touchTrip(tripId);
  });
  return id;
}

/** Nối mục Muốn làm với điểm cùng tên (chưa nối) trong lịch trình. Trả về true nếu nối được. */
async function linkSameName(tripId: string, wishId: string, name: string) {
  const n = name.trim().toLowerCase();
  const stop = await db.stops
    .where('tripId')
    .equals(tripId)
    .and((s) => !s.wishId && s.name.trim().toLowerCase() === n)
    .first();
  if (stop) await db.stops.update(stop.id, { wishId });
  return !!stop;
}

export async function updateWish(id: string, changes: Partial<Wish>) {
  const wish = await db.wishes.get(id);
  if (!wish) return;
  await db.transaction('rw', db.wishes, db.stops, db.trips, async () => {
    await db.wishes.update(id, changes);
    // Đổi tên/vị trí thì cập nhật luôn điểm đã xếp vào lịch trình
    const linked = await db.stops.where('tripId').equals(wish.tripId).and((s) => s.wishId === id).toArray();
    const sync: Partial<Stop> = {};
    if (changes.name) sync.name = changes.name;
    if (changes.lat !== undefined && changes.lng !== undefined) Object.assign(sync, { lat: changes.lat, lng: changes.lng });
    if (Object.keys(sync).length) await Promise.all(linked.map((s) => db.stops.update(s.id, sync)));
    await touchTrip(wish.tripId);
  });
}

export async function deleteWish(id: string) {
  const wish = await db.wishes.get(id);
  if (!wish) return;
  await db.transaction('rw', db.wishes, db.stops, async () => {
    await db.wishes.delete(id);
    await db.stops.where('tripId').equals(wish.tripId).and((s) => s.wishId === id).modify({ wishId: undefined });
  });
}

/** Đánh dấu thành tựu. Điểm đến/check-in đã xếp vào lịch trình thì điểm đó thành "Đã tới". */
export async function completeWish(id: string, info: { doneAt: string; doneNote?: string; doneStopId?: string }) {
  const wish = await db.wishes.get(id);
  if (!wish) return;
  await db.transaction('rw', db.wishes, db.stops, db.trips, async () => {
    let doneStopId = info.doneStopId;
    if (!doneStopId && wish.kind !== 'food') {
      doneStopId = (await db.stops.where('tripId').equals(wish.tripId).and((s) => s.wishId === id).first())?.id;
    }
    await db.wishes.update(id, { done: true, doneAt: info.doneAt, doneNote: info.doneNote, doneStopId });
    if (doneStopId && wish.kind !== 'food') {
      const stop = await db.stops.get(doneStopId);
      if (stop && !stop.visitedAt) await db.stops.update(doneStopId, { visitedAt: Date.now() });
    }
    await touchTrip(wish.tripId);
  });
}

export async function uncompleteWish(id: string) {
  await db.wishes.update(id, { done: false, doneAt: undefined, doneNote: undefined, doneStopId: undefined });
}

/** "Xếp" điểm đến/check-in vào một ngày: tạo điểm trong lịch trình, gắn với mục này. */
export async function scheduleWish(id: string, day: number) {
  const wish = await db.wishes.get(id);
  if (!wish) return;
  if (await linkSameName(wish.tripId, wish.id, wish.name)) return;
  if (wish.lat === undefined || wish.lng === undefined) return;
  await addStop(wish.tripId, day, {
    name: wish.name,
    lat: wish.lat,
    lng: wish.lng,
    address: wish.address,
    gmapsUrl: wish.gmapsUrl,
    wishId: wish.id,
  });
}

/** Chép các mục chưa làm được sang chuyến khác. Bỏ qua mục trùng tên. */
export async function copyUndoneWishes(fromTripId: string, toTripId: string) {
  const from = await db.wishes.where('tripId').equals(fromTripId).toArray();
  const existing = new Set((await db.wishes.where('tripId').equals(toTripId).toArray()).map((w) => w.name.toLowerCase()));
  let n = 0;
  for (const w of from.filter((x) => !x.done).sort((a, b) => a.order - b.order)) {
    if (existing.has(w.name.toLowerCase())) continue;
    const { kind, name, lat, lng, address, gmapsUrl, where, notes } = w;
    await addWish(toTripId, { kind, name, lat, lng, address, gmapsUrl, where, notes });
    n++;
  }
  return n;
}

// ---------- Đặt chỗ ----------

/** Sắp theo giờ; mục chưa có ngày nằm cuối. */
export const useBookings = (tripId: string | undefined) =>
  useLiveQuery(
    async () => {
      if (!tripId) return [];
      const list = await db.bookings.where('tripId').equals(tripId).toArray();
      return list.sort((a, b) => (a.datetime ?? '9999').localeCompare(b.datetime ?? '9999'));
    },
    [tripId],
  );

/** undefined = đang tải, null = không có */
export const useBooking = (id: string | undefined) =>
  useLiveQuery(async () => (id ? ((await db.bookings.get(id)) ?? null) : null), [id]);

export type BookingInput = Omit<Booking, 'id' | 'tripId'>;

export async function saveBooking(tripId: string, input: BookingInput, id?: string) {
  const bookingId = id ?? newId();
  await db.transaction('rw', db.bookings, db.trips, async () => {
    await db.bookings.put({ ...input, id: bookingId, tripId });
    await touchTrip(tripId);
  });
  return bookingId;
}

export async function setBookingStatus(id: string, status: BookingStatus) {
  const b = await db.bookings.get(id);
  if (!b) return;
  await db.bookings.update(id, { status });
  await touchTrip(b.tripId);
}

/** Đặt chỗ của mọi chuyến, gom theo chuyến (cho danh sách chuyến đi) */
export const useBookingsByTrip = () =>
  useLiveQuery(async () => {
    const map = new Map<string, Booking[]>();
    // Bỏ ảnh vé cho nhẹ
    await db.bookings.each(({ image: _image, ...b }) => map.set(b.tripId, [...(map.get(b.tripId) ?? []), b]));
    return map;
  }, []);

export async function deleteBooking(id: string) {
  const b = await db.bookings.get(id);
  if (!b) return;
  await db.transaction('rw', db.bookings, db.expenses, db.trips, async () => {
    await db.bookings.delete(id);
    await db.expenses.where('tripId').equals(b.tripId).and((e) => e.bookingId === id).delete();
    await touchTrip(b.tripId);
  });
}

// ---------- Đồ cần mang ----------

export const usePacking = (tripId: string | undefined) =>
  useLiveQuery(
    async () => {
      if (!tripId) return [];
      const list = await db.packingItems.where('tripId').equals(tripId).toArray();
      return list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    },
    [tripId],
  );

/** Thêm nhiều món, bỏ qua món trùng tên đã có. Trả về số món đã thêm. */
export async function addPackingItems(tripId: string, items: Pick<PackingItem, 'name' | 'group'>[]) {
  let added = 0;
  await db.transaction('rw', db.packingItems, db.trips, async () => {
    const existing = await db.packingItems.where('tripId').equals(tripId).toArray();
    const names = new Set(existing.map((i) => i.name.trim().toLowerCase()));
    let order = Math.max(0, ...existing.map((i) => i.order ?? 0)) + 1;
    for (const item of items) {
      const name = item.name.trim();
      if (!name || names.has(name.toLowerCase())) continue;
      names.add(name.toLowerCase());
      await db.packingItems.add({ id: newId(), tripId, name, group: item.group, packed: false, order: order++ });
      added++;
    }
    if (added) await touchTrip(tripId);
  });
  return added;
}

export const setPacked = (id: string, packed: boolean) => db.packingItems.update(id, { packed });

export const deletePackingItem = (id: string) => db.packingItems.delete(id);

// ---------- Tiện ích ngày ----------

/** Hôm nay theo giờ Việt Nam, 'YYYY-MM-DD' */
export const todayISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

/** 'YYYY-MM-DD' → 'T7, 27/12' */
export const weekdayDate = (iso: string) => dayLabel(iso.slice(0, 10), 0);

/** Số phút → '45 phút', '1 giờ', '1 giờ 30 phút' */
export function formatMinutes(min: number): string {
  const m = Math.max(1, Math.round(min));
  if (m < 60) return `${m} phút`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} giờ ${r} phút` : `${h} giờ`;
}

/** Số ngày của chuyến đi, tính cả ngày đầu và ngày cuối. Tối thiểu 1. */
export function dayCount(startDate: string, endDate: string): number {
  const a = Date.parse(startDate + 'T00:00:00Z');
  const b = Date.parse(endDate + 'T00:00:00Z');
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 1;
  return Math.round((b - a) / 86_400_000) + 1;
}

/** Ngày thứ `index` của chuyến đi, dạng 'T2, 05/01'. */
export function dayLabel(startDate: string, index: number): string {
  const d = new Date(Date.parse(startDate + 'T00:00:00Z') + index * 86_400_000);
  if (Number.isNaN(d.getTime())) return `Ngày ${index + 1}`;
  const wd = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getUTCDay()];
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${wd}, ${dd}/${mm}`;
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

// ---------- Chi phí ----------

/** Chung cả chuyến lên trước, rồi theo ngày, rồi theo lúc thêm */
export const useExpenses = (tripId: string | undefined) =>
  useLiveQuery(
    async () => {
      if (!tripId) return [];
      const list = await db.expenses.where('tripId').equals(tripId).toArray();
      return list.sort((a, b) => (a.day ?? -1) - (b.day ?? -1) || a.createdAt - b.createdAt);
    },
    [tripId],
  );

/** undefined = đang tải, null = không có */
export const useExpense = (id: string | undefined) =>
  useLiveQuery(async () => (id ? ((await db.expenses.get(id)) ?? null) : null), [id]);

/** Khoản tiền của một đặt chỗ. undefined = đang tải, null = chưa có */
export const useBookingExpense = (bookingId: string | undefined) =>
  useLiveQuery(
    async () => (bookingId ? ((await db.expenses.filter((e) => e.bookingId === bookingId).first()) ?? null) : null),
    [bookingId],
  );

export type ExpenseInput = Omit<Expense, 'id' | 'tripId' | 'createdAt'>;

export async function saveExpense(tripId: string, input: ExpenseInput, id?: string) {
  const old = id ? await db.expenses.get(id) : undefined;
  const expenseId = id ?? newId();
  await db.transaction('rw', db.expenses, db.trips, async () => {
    await db.expenses.put({ ...input, id: expenseId, tripId, createdAt: old?.createdAt ?? Date.now() });
    await touchTrip(tripId);
  });
  return expenseId;
}

/** Ghi ai trả một khoản (dùng ở phần Chia tiền, kể cả khoản của đặt chỗ) */
export async function setExpensePayer(id: string, paidBy: string | undefined) {
  const e = await db.expenses.get(id);
  if (!e) return;
  await db.expenses.update(id, { paidBy });
  await touchTrip(e.tripId);
}

export async function deleteExpense(id: string) {
  const e = await db.expenses.get(id);
  if (!e) return;
  await db.expenses.delete(id);
  await touchTrip(e.tripId);
}

/** Đánh dấu đã trả đúng số tiền dự kiến */
export async function payAsPlanned(id: string) {
  const e = await db.expenses.get(id);
  if (e?.planned !== undefined) await db.expenses.update(id, { actual: e.planned });
}

export interface MoneyTotals {
  planned: number;
  actual: number;
  /** Tổng tiền dự kiến của những khoản đã trả (để so sánh công bằng) */
  plannedOfPaid: number;
  /** Khoản phát sinh: có actual mà không có planned */
  extra: number;
  extraCount: number;
  /** Khoản dự kiến chưa trả */
  unpaid: number;
  unpaidCount: number;
  byCategory: Record<ExpenseCategory, { planned: number; actual: number }>;
}

export function moneyTotals(list: Expense[]): MoneyTotals {
  const empty = () => ({ planned: 0, actual: 0 });
  const t: MoneyTotals = {
    planned: 0, actual: 0, plannedOfPaid: 0, extra: 0, extraCount: 0, unpaid: 0, unpaidCount: 0,
    byCategory: { transport: empty(), lodging: empty(), food: empty(), ticket: empty(), shopping: empty(), other: empty() },
  };
  for (const e of list) {
    const c = t.byCategory[e.category] ?? t.byCategory.other;
    t.planned += e.planned ?? 0;
    t.actual += e.actual ?? 0;
    c.planned += e.planned ?? 0;
    c.actual += e.actual ?? 0;
    if (e.actual !== undefined && e.planned !== undefined) t.plannedOfPaid += e.planned;
    if (e.actual !== undefined && e.planned === undefined) {
      t.extra += e.actual;
      t.extraCount++;
    }
    if (e.actual === undefined && e.planned !== undefined) {
      t.unpaid += e.planned;
      t.unpaidCount++;
    }
  }
  return t;
}

/** Tổng tiền từng chuyến (cho danh sách chuyến đi) */
export const useMoneyByTrip = () =>
  useLiveQuery(async () => {
    const map = new Map<string, { planned: number; actual: number }>();
    await db.expenses.each((e) => {
      const m = map.get(e.tripId) ?? { planned: 0, actual: 0 };
      m.planned += e.planned ?? 0;
      m.actual += e.actual ?? 0;
      map.set(e.tripId, m);
    });
    return map;
  }, []);

/**
 * Tiền của một đặt chỗ: tạo / sửa / xoá khoản chi gắn với nó.
 * Không nhập số nào thì xoá khoản chi.
 */
export async function saveBookingMoney(trip: Trip, booking: Booking, planned?: number, actual?: number) {
  const existing = await db.expenses.where('tripId').equals(trip.id).and((e) => e.bookingId === booking.id).first();
  if (planned === undefined && actual === undefined) {
    if (existing) await db.expenses.delete(existing.id);
    return;
  }
  const date = booking.datetime?.slice(0, 10);
  const day = date && date >= trip.startDate && date <= trip.endDate ? dayCount(trip.startDate, date) - 1 : undefined;
  const category: ExpenseCategory = booking.kind === 'hotel' ? 'lodging' : booking.kind === 'other' ? 'other' : 'transport';
  await saveExpense(
    trip.id,
    { ...existing, category, title: booking.title, planned, actual, day: booking.kind === 'hotel' ? undefined : day, bookingId: booking.id },
    existing?.id,
  );
}
