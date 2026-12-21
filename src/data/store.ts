// Kho dữ liệu trong bộ nhớ, luôn khớp với Firestore.
//
// Khi đăng nhập: nghe danh sách chuyến của người đó (memberIds chứa uid), và với mỗi chuyến
// nghe 5 mục con (điểm, đặt chỗ, đồ mang, muốn làm, chi phí). Firestore có bộ nhớ đệm
// trên máy nên mở lại app thấy ngay, mất sóng vẫn đọc được; sửa ở máy khác thì tự cập nhật.
//
// Giao diện đọc qua useStore() (repo.ts). Ghi thì đi thẳng vào Firestore (repo.ts);
// Firestore báo lại thay đổi ngay trên máy này, kể cả khi chưa gửi được lên mạng.
import { useMemo, useSyncExternalStore } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, query, where, type Unsubscribe } from 'firebase/firestore';
import { auth, firestore } from '../lib/firebase';
import { normalizeWish, type Booking, type Expense, type PackingItem, type Stop, type Trip, type Wish } from './db';

export const SUBS = ['stops', 'bookings', 'packingItems', 'wishes', 'expenses'] as const;
export type Sub = (typeof SUBS)[number];

export interface SubRow {
  stops: Stop;
  bookings: Booking;
  packingItems: PackingItem;
  wishes: Wish;
  expenses: Expense;
}

/** Dữ liệu một chuyến. Mỗi mục con là undefined khi chưa tải xong. */
export type TripData = { [K in Sub]?: Map<string, SubRow[K]> };

export interface State {
  uid: string | null;
  /** undefined = đang tải */
  trips?: Map<string, Trip>;
  data: Map<string, TripData>;
}

let state: State = { uid: null, data: new Map() };
const listeners = new Set<() => void>();

function setState(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

export const getState = () => state;

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Đọc kho trong component; `select` chạy lại khi kho đổi hoặc deps đổi. */
export function useStore<T>(select: (s: State) => T, deps: unknown[]): T {
  const s = useSyncExternalStore(subscribe, getState);
  return useMemo(() => select(s), [s, ...deps]);
}

// ---------- Nghe Firestore ----------

let tripsUnsub: Unsubscribe | undefined;
/** Đang nghe mục con của những chuyến nào; mỗi mục con có hàm huỷ nghe và hẹn giờ thử lại */
const watching = new Map<string, Map<Sub, { unsub?: Unsubscribe; timer?: ReturnType<typeof setTimeout> }>>();

function report(what: string) {
  return (e: Error) => console.error(`Không đọc được ${what}:`, e);
}

/** Sửa dữ liệu bản cũ ngay khi đọc vào */
function normalizeRow(sub: Sub, row: Record<string, unknown>) {
  return sub === 'wishes' ? normalizeWish(row) : row;
}

function setRows(tripId: string, sub: Sub, rows: Map<string, unknown>) {
  const data = new Map(state.data);
  data.set(tripId, { ...data.get(tripId), [sub]: rows });
  setState({ ...state, data });
}

function watchSub(tripId: string, sub: Sub, attempt = 0) {
  const slot = watching.get(tripId)?.get(sub);
  if (!slot) return;
  slot.unsub = onSnapshot(
    collection(firestore, 'trips', tripId, sub),
    (snap) => {
      attempt = 0;
      setRows(tripId, sub, new Map(snap.docs.map((d) => [d.id, normalizeRow(sub, { ...d.data(), id: d.id })])));
    },
    (e) => {
      // Chuyến vừa tạo trên máy này mà máy chủ chưa nhận xong thì máy chủ từ chối đọc mục con:
      // giữ dữ liệu đang có, thử nghe lại sau ít giây. Bị bỏ khỏi chuyến thì danh sách chuyến
      // sẽ không còn chuyến này và việc thử lại dừng.
      report(`${sub} của chuyến ${tripId}`)(e);
      if (!state.data.get(tripId)?.[sub]) setRows(tripId, sub, new Map());
      slot.unsub = undefined;
      if (attempt < 8) slot.timer = setTimeout(() => watchSub(tripId, sub, attempt + 1), Math.min(30_000, 1000 * 2 ** attempt));
    },
  );
}

function watchTrip(tripId: string) {
  watching.set(tripId, new Map(SUBS.map((sub) => [sub, {}])));
  SUBS.forEach((sub) => watchSub(tripId, sub));
}

function unwatchTrip(tripId: string) {
  watching.get(tripId)?.forEach((slot) => {
    slot.unsub?.();
    clearTimeout(slot.timer);
  });
  watching.delete(tripId);
}

function stopAll() {
  tripsUnsub?.();
  tripsUnsub = undefined;
  [...watching.keys()].forEach(unwatchTrip);
}

function start(uid: string) {
  tripsUnsub = onSnapshot(
    query(collection(firestore, 'trips'), where('memberIds', 'array-contains', uid)),
    (snap) => {
      const trips = new Map(snap.docs.map((d) => [d.id, { ...d.data(), id: d.id } as Trip]));
      const data = new Map(state.data);
      for (const id of trips.keys()) if (!watching.has(id)) watchTrip(id);
      for (const id of [...watching.keys()]) {
        if (trips.has(id)) continue;
        unwatchTrip(id);
        data.delete(id);
      }
      setState({ ...state, trips, data });
    },
    (e) => {
      report('danh sách chuyến đi')(e);
      if (!state.trips) setState({ ...state, trips: new Map() });
    },
  );
}

onAuthStateChanged(auth, (user) => {
  const uid = user?.uid ?? null;
  if (uid === state.uid) return;
  stopAll();
  setState({ uid, trips: undefined, data: new Map() });
  if (uid) start(uid);
});

// ---------- Tra cứu ----------

/** Danh sách một mục con của chuyến; undefined khi chưa tải xong */
export function rowsOf<K extends Sub>(s: State, tripId: string, sub: K): SubRow[K][] | undefined {
  const m = s.data.get(tripId)?.[sub] as Map<string, SubRow[K]> | undefined;
  return m && [...m.values()];
}

/** Tìm một dòng theo id trong mọi chuyến */
export function findRow<K extends Sub>(sub: K, id: string, s: State = state): SubRow[K] | undefined {
  for (const d of s.data.values()) {
    const row = (d[sub] as Map<string, SubRow[K]> | undefined)?.get(id);
    if (row) return row;
  }
  return undefined;
}

/** Chờ tới khi danh sách chuyến và mọi mục con của các chuyến `tripIds` (mặc định: tất cả) đã tải */
export function whenLoaded(tripIds?: string[]): Promise<State> {
  const ready = (s: State) =>
    !!s.trips && (tripIds ?? [...s.trips.keys()]).every((id) => !s.trips!.has(id) || SUBS.every((sub) => s.data.get(id)?.[sub]));
  if (ready(state)) return Promise.resolve(state);
  return new Promise((resolve) => {
    const off = subscribe(() => {
      if (!ready(state)) return;
      off();
      resolve(state);
    });
  });
}
