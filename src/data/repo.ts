// Mọi thao tác đọc/ghi dữ liệu đi qua file này.
// Đọc: từ kho trong bộ nhớ (store.ts), luôn khớp với Firestore.
// Ghi: gom thành một lô (batch) ghi vào Firestore. Firestore ghi ngay vào bộ nhớ đệm trên máy
// và báo lại cho kho, rồi tự gửi lên mạng khi có sóng. Vì vậy các hàm ghi không chờ mạng.
import { FirebaseError } from 'firebase/app';
import { deleteField, doc, writeBatch, type DocumentReference } from 'firebase/firestore';
import { auth, firestore } from '../lib/firebase';
import type { Booking, BookingStatus, Expense, ExpenseCategory, PackingItem, Stop, Trip, TripPlace, Wish } from './db';
import { findRow, getState, rowsOf, useStore, type State, type Sub, type SubRow } from './store';
import { timeOrder } from '../lib/timeOrder';

export const newId = () => crypto.randomUUID();

// ---------- Ghi vào Firestore ----------

type Op =
  | { kind: 'set'; ref: DocumentReference; data: object }
  | { kind: 'update'; ref: DocumentReference; data: object }
  | { kind: 'delete'; ref: DocumentReference };

const tripRef = (id: string) => doc(firestore, 'trips', id);
const subRef = (tripId: string, sub: Sub, id: string) => doc(firestore, 'trips', tripId, sub, id);

/** Trường có giá trị undefined = xoá trường đó (giống Dexie trước đây) */
function patch(o: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === undefined ? deleteField() : v]));
}

/** Một lô thay đổi, ghi cùng lúc: hoặc tất cả, hoặc không gì cả */
class Changes {
  ops: Op[] = [];
  set(ref: DocumentReference, data: object) {
    this.ops.push({ kind: 'set', ref, data });
  }
  update(ref: DocumentReference, data: object) {
    this.ops.push({ kind: 'update', ref, data: patch(data) });
  }
  delete(ref: DocumentReference) {
    this.ops.push({ kind: 'delete', ref });
  }
  setRow<K extends Sub>(sub: K, row: SubRow[K]) {
    this.set(subRef(row.tripId, sub, row.id), row);
  }
  updateRow(sub: Sub, row: { id: string; tripId: string }, data: object) {
    this.update(subRef(row.tripId, sub, row.id), data);
  }
  deleteRow(sub: Sub, row: { id: string; tripId: string }) {
    this.delete(subRef(row.tripId, sub, row.id));
  }
  touch(tripId: string) {
    this.update(tripRef(tripId), { updatedAt: Date.now() });
  }
  /** Không chờ mạng: lỗi (ví dụ chỉ có quyền xem) thì báo cho người dùng */
  commit() {
    // Firestore giới hạn 500 thao tác mỗi lô; các lô được gửi đúng thứ tự
    for (let i = 0; i < this.ops.length; i += 450) {
      const b = writeBatch(firestore);
      for (const op of this.ops.slice(i, i + 450)) {
        if (op.kind === 'set') b.set(op.ref, op.data);
        else if (op.kind === 'update') b.update(op.ref, op.data);
        else b.delete(op.ref);
      }
      b.commit().catch(saveFailed);
    }
    this.ops = [];
  }
}

function saveFailed(e: unknown) {
  console.error('Không lưu được:', e);
  const code = e instanceof FirebaseError ? e.code : '';
  alert(
    code === 'permission-denied'
      ? 'Không lưu được: bạn chỉ có quyền xem chuyến đi này (hoặc đã bị bỏ khỏi chuyến).'
      : `Không lưu được thay đổi vừa rồi${code ? ` (${code})` : ''}. Thử lại sau.`,
  );
}

/** Thứ tự tiếp theo trong một danh sách. Nhớ số vừa cấp để thêm liên tiếp nhiều mục không bị trùng. */
const lastOrder = new Map<string, number>();
function nextOrder(key: string, list: { order?: number }[], start = 0) {
  const base = list.length ? Math.max(start - 1, ...list.map((o) => o.order ?? 0)) + 1 : start;
  const prev = lastOrder.get(key);
  const v = prev !== undefined && prev >= base ? prev + 1 : base;
  lastOrder.set(key, v);
  return v;
}

const rows = <K extends Sub>(tripId: string, sub: K) => rowsOf(getState(), tripId, sub) ?? [];

// ---------- Đọc (tự cập nhật giao diện khi dữ liệu đổi) ----------

/** Một dòng theo id. undefined = đang tải, null = không có */
function useRow<K extends Sub>(sub: K, id: string | undefined): SubRow[K] | null | undefined {
  return useStore(
    (s) => {
      if (!id) return null;
      const row = findRow(sub, id, s);
      if (row) return row;
      return s.trips && [...s.trips.keys()].every((t) => s.data.get(t)?.[sub]) ? null : undefined;
    },
    [sub, id],
  );
}

/** Gom một mục con của mọi chuyến theo chuyến */
function byTrip<K extends Sub, T>(s: State, sub: K, make: (list: SubRow[K][]) => T): Map<string, T> | undefined {
  if (!s.trips) return undefined;
  const map = new Map<string, T>();
  for (const id of s.trips.keys()) {
    const list = rowsOf(s, id, sub);
    if (list) map.set(id, make(list));
  }
  return map;
}

export const useTrips = () =>
  useStore((s) => s.trips && [...s.trips.values()].sort((a, b) => b.startDate.localeCompare(a.startDate)), []);

export { timeOrder };

export const useTrip = (id: string | undefined) => useStore((s) => (id ? s.trips?.get(id) : undefined), [id]);

export const useStops = (tripId: string | undefined) =>
  useStore(
    (s) => {
      if (!tripId) return [];
      const list = rowsOf(s, tripId, 'stops');
      if (!list) return list;
      const days = [...new Set(list.map((x) => x.day))].sort((a, b) => a - b);
      return days.flatMap((d) => timeOrder(list.filter((x) => x.day === d)));
    },
    [tripId],
  );

/** Số điểm của từng chuyến đi */
export const useStopCounts = () => useStore((s) => byTrip(s, 'stops', (l) => l.length), []);

// ---------- Chuyến đi ----------

export type TripInput = Pick<Trip, 'name' | 'destination' | 'startDate' | 'endDate' | 'notes' | 'cover' | 'place' | 'people' | 'budget' | 'coverPhoto' | 'members'>;

export async function createTrip(input: TripInput): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Chưa đăng nhập');
  const now = Date.now();
  const id = newId();
  const c = new Changes();
  c.set(tripRef(id), { ...input, id, createdAt: now, updatedAt: now, ownerId: uid, memberIds: [uid], roles: { [uid]: 'owner' } });
  c.commit();
  return id;
}

export async function updateTrip(id: string, input: TripInput) {
  const before = getState().trips?.get(id);
  const c = new Changes();
  c.update(tripRef(id), { ...input, updatedAt: Date.now() });
  // Nếu chuyến đi ngắn lại, dồn các điểm và khoản chi của ngày bị cắt về ngày cuối.
  const lastDay = dayCount(input.startDate, input.endDate) - 1;
  for (const s of rows(id, 'stops')) if (s.day > lastDay) c.updateRow('stops', s, { day: lastDay });
  // Đổi tên người đi: các khoản "ai trả" đổi theo (so theo vị trí trong danh sách)
  const was = before?.members ?? [];
  const now = input.members ?? [];
  const renamed = new Map(was.map((m, i) => [m, now[i]] as const).filter(([a, b]) => b && a !== b));
  for (const e of rows(id, 'expenses')) {
    const changes: Partial<Expense> = {};
    if (e.day !== undefined && e.day > lastDay) changes.day = lastDay;
    if (e.paidBy) {
      if (!now.length) changes.paidBy = undefined;
      else if (renamed.has(e.paidBy)) changes.paidBy = renamed.get(e.paidBy);
      else if (!now.includes(e.paidBy)) changes.paidBy = undefined;
    }
    if (Object.keys(changes).length) c.updateRow('expenses', e, changes);
  }
  c.commit();
}

export async function deleteTrip(id: string) {
  const c = new Changes();
  // Xoá các mục con trước, chuyến đi sau cùng (quy tắc bảo mật cần chuyến còn tồn tại)
  for (const sub of ['expenses', 'wishes', 'stops', 'bookings', 'packingItems'] as const) {
    for (const r of rows(id, sub)) c.deleteRow(sub, r);
  }
  c.delete(tripRef(id));
  c.commit();
}

// ---------- Điểm dừng ----------

export type StopInput = Omit<Stop, 'id' | 'tripId' | 'day' | 'order'>;

function dayStops(tripId: string, day: number, exceptId?: string) {
  return timeOrder(rows(tripId, 'stops').filter((s) => s.day === day && s.id !== exceptId));
}

/** Đánh số lại các điểm trong ngày 0, 1, 2… */
function renumber(c: Changes, list: Stop[]) {
  list.forEach((s, order) => {
    if (s.order !== order) c.updateRow('stops', s, { order });
  });
}

function addStopTo(c: Changes, tripId: string, day: number, input: StopInput) {
  const id = newId();
  // Lưu lại thứ tự đang hiện, để điểm chưa có giờ thêm vào thì nằm cuối ngày
  const list = dayStops(tripId, day);
  renumber(c, list);
  const order = nextOrder(`s:${tripId}:${day}`, list.map((_, i) => ({ order: i })));
  c.setRow('stops', { ...input, id, tripId, day, order });
  c.touch(tripId);
  return id;
}

/**
 * Thêm điểm đứng ngay sau một điểm có sẵn (chưa có giờ thì đi theo điểm đó khi xếp theo giờ).
 * list: các điểm của ngày theo thứ tự đang hiện; được cập nhật luôn để thêm tiếp nhiều điểm trong cùng lô.
 */
function insertStopAfter(c: Changes, tripId: string, day: number, input: StopInput, afterId: string | undefined, list: Stop[]) {
  const at = afterId ? list.findIndex((s) => s.id === afterId) + 1 : 0;
  const pos = at > 0 ? at : list.length;
  const stop: Stop = { ...input, id: newId(), tripId, day, order: pos };
  const next = [...list.slice(0, pos), stop, ...list.slice(pos)].map((s, order) => {
    if (s === stop || s.order === order) return s;
    c.updateRow('stops', s, { order });
    return { ...s, order };
  });
  c.setRow('stops', stop);
  c.touch(tripId);
  list.splice(0, list.length, ...next);
  return stop;
}

export async function addStop(tripId: string, day: number, input: StopInput) {
  const c = new Changes();
  const id = addStopTo(c, tripId, day, input);
  c.commit();
  return id;
}

export async function updateStop(id: string, changes: Partial<StopInput>) {
  const stop = findRow('stops', id);
  if (!stop) return;
  const c = new Changes();
  c.updateRow('stops', stop, changes);
  // Đổi giờ: xếp lại cả ngày theo giờ mới và lưu thứ tự
  if ('time' in changes && changes.time !== stop.time) {
    renumber(c, timeOrder(dayStops(stop.tripId, stop.day).map((s) => (s.id === id ? { ...s, time: changes.time } : s))).map((s) => (s.id === id ? stop : s)));
  }
  c.touch(stop.tripId);
  c.commit();
}

export async function deleteStop(id: string) {
  const stop = findRow('stops', id);
  if (!stop) return;
  const c = new Changes();
  c.deleteRow('stops', stop);
  // Khoản chi vẫn giữ, chỉ bỏ gắn với điểm
  for (const e of rows(stop.tripId, 'expenses')) if (e.stopId === id) c.updateRow('expenses', e, { stopId: undefined });
  // Mục Muốn làm vẫn giữ, chỉ thành "chưa xếp ngày"; mục định làm ở điểm này thì vẫn ở lại ngày đó
  for (const w of rows(stop.tripId, 'wishes')) {
    const ch: Partial<Wish> = {};
    if (w.doneStopId === id) ch.doneStopId = undefined;
    if (w.stopId === id) Object.assign(ch, { stopId: undefined, day: stop.day });
    if (Object.keys(ch).length) c.updateRow('wishes', w, ch);
  }
  renumber(c, dayStops(stop.tripId, stop.day, id));
  c.touch(stop.tripId);
  c.commit();
}

/** Đổi chỗ với điểm liền trước (-1) hoặc liền sau (+1) trong cùng ngày. */
export async function moveStop(id: string, direction: -1 | 1) {
  const stop = findRow('stops', id);
  if (!stop) return;
  const list = dayStops(stop.tripId, stop.day);
  const i = list.findIndex((s) => s.id === id);
  const j = i + direction;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  const c = new Changes();
  renumber(c, list);
  c.commit();
}

/** Chuyển điểm sang ngày khác (thêm vào cuối ngày đó). */
export async function moveStopToDay(id: string, day: number) {
  const stop = findRow('stops', id);
  if (!stop || stop.day === day) return;
  const c = new Changes();
  const target = dayStops(stop.tripId, day);
  renumber(c, target);
  const order = nextOrder(`s:${stop.tripId}:${day}`, target.map((_, i) => ({ order: i })));
  c.updateRow('stops', stop, { day, order });
  renumber(c, dayStops(stop.tripId, stop.day, id));
  // Khoản chi ở điểm này đi theo điểm sang ngày mới
  for (const e of rows(stop.tripId, 'expenses')) if (e.stopId === id) c.updateRow('expenses', e, { day });
  c.commit();
}

/** Lưu ý trong ngày */
/** Đặt nơi ở cho các đêm; place = null thì các đêm đó dùng lại điểm đến chính */
export async function setStays(tripId: string, nights: number[], place: TripPlace | null) {
  if (!nights.length) return;
  const c = new Changes();
  const data: Record<string, unknown> = { updatedAt: Date.now() };
  for (const n of nights) data[`stays.${n}`] = place ?? undefined;
  c.update(tripRef(tripId), data);
  c.commit();
}

export async function setDayNote(tripId: string, day: number, text: string) {
  if (!getState().trips?.has(tripId)) return;
  const c = new Changes();
  // Chỉ ghi đúng ngày này, để hai người sửa hai ngày khác nhau không đè lên nhau
  c.update(tripRef(tripId), { [`dayNotes.${day}`]: text.trim() || undefined, updatedAt: Date.now() });
  c.commit();
}

/** Ngày thứ `day` của chuyến đi, 'YYYY-MM-DD' */
export const dateOfDay = (startDate: string, day: number) =>
  new Date(Date.parse(startDate + 'T00:00:00Z') + day * 86_400_000).toISOString().slice(0, 10);

/** Hôm nay nếu đang trong chuyến, nếu không thì ngày của điểm đó trong lịch trình. */
function achievedDate(stop?: Stop): string {
  const today = todayISO();
  if (!stop) return today;
  const trip = getState().trips?.get(stop.tripId);
  if (!trip || (today >= trip.startDate && today <= trip.endDate)) return today;
  return dateOfDay(trip.startDate, stop.day);
}

/** Bấm "Đã tới": ghi giờ tới, và đánh dấu luôn mục Muốn làm gắn với điểm này. */
export async function setVisited(stopId: string, visited: boolean) {
  const stop = findRow('stops', stopId);
  if (!stop) return;
  const doneAt = achievedDate(stop);
  const c = new Changes();
  c.updateRow('stops', stop, { visitedAt: visited ? Date.now() : undefined });
  const wish = stop.wishId ? findRow('wishes', stop.wishId) : undefined;
  if (wish && visited && !wish.done) c.updateRow('wishes', wish, { done: true, doneAt, doneStopId: stopId });
  if (wish && !visited && wish.done && wish.doneStopId === stopId) {
    c.updateRow('wishes', wish, { done: false, doneAt: undefined, doneStopId: undefined });
  }
  c.touch(stop.tripId);
  c.commit();
}

// ---------- Muốn làm ----------

export const useWishes = (tripId: string | undefined) =>
  useStore(
    (s) => {
      if (!tripId) return [];
      return rowsOf(s, tripId, 'wishes')?.sort((a, b) => a.order - b.order);
    },
    [tripId],
  );

export const useWish = (id: string | undefined) => useRow('wishes', id);

export interface WishStats {
  total: number;
  done: number;
  food: number;
  /** Chỗ chụp ảnh 📸 đã tới (cũng được tính trong place) */
  photo: number;
  place: number;
}

export const wishStats = (list: Wish[]): WishStats => ({
  total: list.length,
  done: list.filter((w) => w.done).length,
  food: list.filter((w) => w.done && w.kind === 'food').length,
  photo: list.filter((w) => w.done && w.kind === 'place' && w.photo).length,
  place: list.filter((w) => w.done && w.kind === 'place').length,
});

/** Thống kê Muốn làm của mọi chuyến đi, cho danh sách chuyến đi */
export const useWishStats = () => useStore((s) => byTrip(s, 'wishes', wishStats), []);

export type WishInput = Omit<Wish, 'id' | 'tripId' | 'order' | 'done' | 'doneAt' | 'doneNote' | 'doneStopId'>;

export async function addWish(tripId: string, input: WishInput) {
  const id = newId();
  const c = new Changes();
  const order = nextOrder(`w:${tripId}`, rows(tripId, 'wishes'), 1);
  c.setRow('wishes', { ...input, id, tripId, order, done: false });
  // Lịch trình đã có điểm trùng tên thì nối luôn, không cần "Xếp"
  if (input.kind !== 'food') linkSameName(c, tripId, id, input.name);
  c.touch(tripId);
  c.commit();
  return id;
}

/** Nối mục Muốn làm với điểm cùng tên (chưa nối) trong lịch trình. Trả về true nếu nối được. */
function linkSameName(c: Changes, tripId: string, wishId: string, name: string) {
  const n = name.trim().toLowerCase();
  const stop = rows(tripId, 'stops').find((s) => !s.wishId && s.name.trim().toLowerCase() === n);
  if (stop) c.updateRow('stops', stop, { wishId });
  return !!stop;
}

export async function updateWish(id: string, changes: Partial<Wish>) {
  const wish = findRow('wishes', id);
  if (!wish) return;
  const c = new Changes();
  c.updateRow('wishes', wish, changes);
  // Đổi tên/vị trí thì cập nhật luôn điểm đã xếp vào lịch trình
  const sync: Partial<Stop> = {};
  if (changes.name) sync.name = changes.name;
  if (changes.lat !== undefined && changes.lng !== undefined) Object.assign(sync, { lat: changes.lat, lng: changes.lng });
  if (Object.keys(sync).length) for (const s of rows(wish.tripId, 'stops')) if (s.wishId === id) c.updateRow('stops', s, sync);
  c.touch(wish.tripId);
  c.commit();
}

export async function deleteWish(id: string) {
  const wish = findRow('wishes', id);
  if (!wish) return;
  const c = new Changes();
  c.deleteRow('wishes', wish);
  for (const s of rows(wish.tripId, 'stops')) if (s.wishId === id) c.updateRow('stops', s, { wishId: undefined });
  c.commit();
}

/** Đánh dấu thành tựu. Điểm đến/check-in đã xếp vào lịch trình thì điểm đó thành "Đã tới". */
export async function completeWish(id: string, info: { doneAt: string; doneNote?: string; doneStopId?: string }) {
  const wish = findRow('wishes', id);
  if (!wish) return;
  const c = new Changes();
  let doneStopId = info.doneStopId;
  if (!doneStopId && wish.kind !== 'food') doneStopId = rows(wish.tripId, 'stops').find((s) => s.wishId === id)?.id;
  c.updateRow('wishes', wish, { done: true, doneAt: info.doneAt, doneNote: info.doneNote, doneStopId });
  if (doneStopId && wish.kind !== 'food') {
    const stop = findRow('stops', doneStopId);
    if (stop && !stop.visitedAt) c.updateRow('stops', stop, { visitedAt: Date.now() });
  }
  c.touch(wish.tripId);
  c.commit();
}

export async function uncompleteWish(id: string) {
  const wish = findRow('wishes', id);
  if (!wish) return;
  const c = new Changes();
  c.updateRow('wishes', wish, { done: false, doneAt: undefined, doneNote: undefined, doneStopId: undefined });
  c.commit();
}

/** Điểm trong lịch trình tạo từ một mục Muốn làm */
const stopFromWish = (wish: Wish & { lat: number; lng: number }): StopInput => ({
  name: wish.name,
  lat: wish.lat,
  lng: wish.lng,
  address: wish.address,
  gmapsUrl: wish.gmapsUrl,
  wishId: wish.id,
  kind: wish.photo ? 'photo' : wish.kind === 'food' ? 'food' : undefined,
});

/**
 * Đưa nhiều mục Muốn làm vào lịch trình một lần (gợi ý "Xếp ngày" của AI).
 * Mỗi mục thành một điểm chưa có giờ, đứng ngay sau điểm gần nó (after), không có thì cuối ngày.
 */
export async function scheduleWishes(plan: { id: string; day: number; after?: string }[]) {
  const c = new Changes();
  const lists = new Map<number, Stop[]>();
  for (const p of plan) {
    const wish = findRow('wishes', p.id);
    if (!wish || wish.lat === undefined || wish.lng === undefined) continue;
    if (rows(wish.tripId, 'stops').some((s) => s.wishId === wish.id)) continue;
    if (!lists.has(p.day)) lists.set(p.day, dayStops(wish.tripId, p.day));
    insertStopAfter(c, wish.tripId, p.day, stopFromWish(wish as Wish & { lat: number; lng: number }), p.after, lists.get(p.day)!);
    // Đã thành điểm của ngày: bỏ gắn "Muốn làm trong ngày" cũ
    if (wish.day !== undefined || wish.stopId) c.updateRow('wishes', wish, { day: undefined, stopId: undefined });
  }
  c.commit();
}

/** "Xếp" điểm đến/check-in vào một ngày: tạo điểm trong lịch trình, gắn với mục này. */
export async function scheduleWish(id: string, day: number) {
  const wish = findRow('wishes', id);
  if (!wish) return;
  const c = new Changes();
  if (!linkSameName(c, wish.tripId, wish.id, wish.name)) {
    if (wish.lat === undefined || wish.lng === undefined) return;
    addStopTo(c, wish.tripId, day, {
      name: wish.name,
      lat: wish.lat,
      lng: wish.lng,
      address: wish.address,
      gmapsUrl: wish.gmapsUrl,
      wishId: wish.id,
      kind: wish.photo ? 'photo' : undefined,
    });
  }
  c.commit();
}

/** Gắn mục Muốn làm vào một điểm, một ngày, hoặc bỏ gắn (null) */
export async function attachWish(id: string, target: { stopId: string } | { day: number } | null) {
  const wish = findRow('wishes', id);
  if (!wish) return;
  const c = new Changes();
  c.updateRow('wishes', wish, {
    stopId: target && 'stopId' in target ? target.stopId : undefined,
    day: target && 'day' in target ? target.day : undefined,
  });
  c.touch(wish.tripId);
  c.commit();
}

/** Ngày đạt cho mục tích nhanh trong lịch trình: đang đi thì hôm nay, không thì ngày của lịch trình */
function wishDoneDate(tripId: string, day: number) {
  const trip = getState().trips?.get(tripId);
  const today = todayISO();
  if (!trip || (today >= trip.startDate && today <= trip.endDate)) return today;
  return dateOfDay(trip.startDate, day);
}

/** Tích / bỏ tích một mục Muốn làm ngay trong lịch trình (không hỏi cảm nhận) */
export async function tickWish(id: string, done: boolean) {
  const wish = findRow('wishes', id);
  if (!wish) return;
  if (!done) return uncompleteWish(id);
  const stop = wish.stopId ? findRow('stops', wish.stopId) : undefined;
  const day = stop?.day ?? wish.day ?? 0;
  const c = new Changes();
  c.updateRow('wishes', wish, { done: true, doneAt: wishDoneDate(wish.tripId, day), doneStopId: stop?.id ?? wish.doneStopId });
  c.touch(wish.tripId);
  c.commit();
}

/** Tích món "🍜 Nên ăn" của một điểm: dùng mục Muốn làm cùng tên nếu có, chưa có thì tạo mới (đã ăn) */
export async function tickStopFood(stopId: string, name: string) {
  const stop = findRow('stops', stopId);
  if (!stop) return;
  const n = name.trim().toLowerCase();
  const same = rows(stop.tripId, 'wishes').find((w) => w.kind === 'food' && !w.done && w.name.trim().toLowerCase() === n);
  const c = new Changes();
  const done = { done: true, doneAt: wishDoneDate(stop.tripId, stop.day), doneStopId: stopId, stopId, day: undefined };
  if (same) c.updateRow('wishes', same, done);
  else {
    const order = nextOrder(`w:${stop.tripId}`, rows(stop.tripId, 'wishes'), 1);
    c.setRow('wishes', { id: newId(), tripId: stop.tripId, kind: 'food', name: name.trim(), order, ...done });
  }
  c.touch(stop.tripId);
  c.commit();
}

/** Chép các mục chưa làm được sang chuyến khác. Bỏ qua mục trùng tên. */
export async function copyUndoneWishes(fromTripId: string, toTripId: string) {
  const existing = new Set(rows(toTripId, 'wishes').map((w) => w.name.toLowerCase()));
  let n = 0;
  for (const w of rows(fromTripId, 'wishes')
    .filter((x) => !x.done)
    .sort((a, b) => a.order - b.order)) {
    if (existing.has(w.name.toLowerCase())) continue;
    existing.add(w.name.toLowerCase());
    const { kind, photo, name, lat, lng, address, gmapsUrl, where, notes } = w;
    await addWish(toTripId, { kind, photo, name, lat, lng, address, gmapsUrl, where, notes });
    n++;
  }
  return n;
}

// ---------- Đặt chỗ ----------

/** Sắp theo giờ; mục chưa có ngày nằm cuối. */
export const useBookings = (tripId: string | undefined) =>
  useStore(
    (s) => {
      if (!tripId) return [];
      return rowsOf(s, tripId, 'bookings')?.sort((a, b) => (a.datetime ?? '9999').localeCompare(b.datetime ?? '9999'));
    },
    [tripId],
  );

/** undefined = đang tải, null = không có */
export const useBooking = (id: string | undefined) => useRow('bookings', id);

export type BookingInput = Omit<Booking, 'id' | 'tripId'>;

/** Firestore giới hạn mỗi bản ghi 1 MB; chừa chỗ cho các trường khác */
const MAX_IMAGE_CHARS = 900_000;

export async function saveBooking(tripId: string, input: BookingInput, id?: string) {
  if (input.image && input.image.length > MAX_IMAGE_CHARS) throw new Error('Ảnh vé quá lớn. Hãy chụp lại gọn hơn hoặc cắt bớt ảnh.');
  const bookingId = id ?? newId();
  const c = new Changes();
  c.setRow('bookings', { ...input, id: bookingId, tripId });
  c.touch(tripId);
  c.commit();
  return bookingId;
}

export async function setBookingStatus(id: string, status: BookingStatus) {
  const b = findRow('bookings', id);
  if (!b) return;
  const c = new Changes();
  c.updateRow('bookings', b, { status });
  c.touch(b.tripId);
  c.commit();
}

/** Đặt chỗ của mọi chuyến, gom theo chuyến (cho danh sách chuyến đi) */
export const useBookingsByTrip = () =>
  // Bỏ ảnh vé cho nhẹ
  useStore((s) => byTrip(s, 'bookings', (l) => l.map(({ image: _image, ...b }) => b as Booking)), []);

export async function deleteBooking(id: string) {
  const b = findRow('bookings', id);
  if (!b) return;
  const c = new Changes();
  c.deleteRow('bookings', b);
  for (const e of rows(b.tripId, 'expenses')) if (e.bookingId === id) c.deleteRow('expenses', e);
  c.touch(b.tripId);
  c.commit();
}

// ---------- Đồ cần mang ----------

export const usePacking = (tripId: string | undefined) =>
  useStore(
    (s) => {
      if (!tripId) return [];
      return rowsOf(s, tripId, 'packingItems')?.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    },
    [tripId],
  );

/** Thêm nhiều món, bỏ qua món trùng tên đã có. Trả về số món đã thêm. */
export async function addPackingItems(tripId: string, items: Pick<PackingItem, 'name' | 'group'>[]) {
  const existing = rows(tripId, 'packingItems');
  const names = new Set(existing.map((i) => i.name.trim().toLowerCase()));
  const c = new Changes();
  let added = 0;
  for (const item of items) {
    const name = item.name.trim();
    if (!name || names.has(name.toLowerCase())) continue;
    names.add(name.toLowerCase());
    const order = nextOrder(`p:${tripId}`, existing, 1);
    c.setRow('packingItems', { id: newId(), tripId, name, group: item.group, packed: false, order });
    added++;
  }
  if (added) {
    c.touch(tripId);
    c.commit();
  }
  return added;
}

export async function setPacked(id: string, packed: boolean) {
  const item = findRow('packingItems', id);
  if (!item) return;
  const c = new Changes();
  c.updateRow('packingItems', item, { packed });
  c.commit();
}

export async function deletePackingItem(id: string) {
  const item = findRow('packingItems', id);
  if (!item) return;
  const c = new Changes();
  c.deleteRow('packingItems', item);
  c.commit();
}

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
  useStore(
    (s) => {
      if (!tripId) return [];
      return rowsOf(s, tripId, 'expenses')?.sort((a, b) => (a.day ?? -1) - (b.day ?? -1) || a.createdAt - b.createdAt);
    },
    [tripId],
  );

/** undefined = đang tải, null = không có */
export const useExpense = (id: string | undefined) => useRow('expenses', id);

/** Khoản tiền của một đặt chỗ. undefined = đang tải, null = chưa có */
export const useBookingExpense = (bookingId: string | undefined) =>
  useStore(
    (s) => {
      if (!bookingId) return null;
      const booking = findRow('bookings', bookingId, s);
      const tripIds = booking ? [booking.tripId] : [...(s.trips?.keys() ?? [])];
      for (const t of tripIds) {
        const e = rowsOf(s, t, 'expenses')?.find((x) => x.bookingId === bookingId);
        if (e) return e;
      }
      return s.trips && tripIds.every((t) => s.data.get(t)?.expenses) ? null : undefined;
    },
    [bookingId],
  );

export type ExpenseInput = Omit<Expense, 'id' | 'tripId' | 'createdAt'>;

export async function saveExpense(tripId: string, input: ExpenseInput, id?: string) {
  const old = id ? findRow('expenses', id) : undefined;
  const expenseId = id ?? newId();
  const c = new Changes();
  c.setRow('expenses', { ...input, id: expenseId, tripId, createdAt: old?.createdAt ?? Date.now() });
  c.touch(tripId);
  c.commit();
  return expenseId;
}

/** Ghi ai trả một khoản (dùng ở phần Chia tiền, kể cả khoản của đặt chỗ) */
export async function setExpensePayer(id: string, paidBy: string | undefined) {
  const e = findRow('expenses', id);
  if (!e) return;
  const c = new Changes();
  c.updateRow('expenses', e, { paidBy });
  c.touch(e.tripId);
  c.commit();
}

export async function deleteExpense(id: string) {
  const e = findRow('expenses', id);
  if (!e) return;
  const c = new Changes();
  c.deleteRow('expenses', e);
  c.touch(e.tripId);
  c.commit();
}

/** Đánh dấu đã trả đúng số tiền dự kiến */
export async function payAsPlanned(id: string) {
  const e = findRow('expenses', id);
  if (e?.planned === undefined) return;
  const c = new Changes();
  c.updateRow('expenses', e, { actual: e.planned });
  c.commit();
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
  useStore(
    (s) =>
      byTrip(s, 'expenses', (l) =>
        l.reduce((m, e) => ({ planned: m.planned + (e.planned ?? 0), actual: m.actual + (e.actual ?? 0) }), { planned: 0, actual: 0 }),
      ),
    [],
  );

/**
 * Tiền của một đặt chỗ: tạo / sửa / xoá khoản chi gắn với nó.
 * Không nhập số nào thì xoá khoản chi.
 */
export async function saveBookingMoney(trip: Trip, booking: Booking, planned?: number, actual?: number) {
  const existing = rows(trip.id, 'expenses').find((e) => e.bookingId === booking.id);
  if (planned === undefined && actual === undefined) {
    if (existing) await deleteExpense(existing.id);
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
