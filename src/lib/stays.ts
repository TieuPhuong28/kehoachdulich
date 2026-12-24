// Nơi ở từng đêm. Đêm d = đêm sau ngày d (0 = tối ngày đầu). Ngày cuối thường về nhà nên không có đêm.
// Đêm chưa đặt riêng thì dùng 📍 Điểm đến chính (trip.place), nên chuyến ở một chỗ không phải nhập gì thêm.
import type { Trip, TripPlace } from '../data/db';

export type StayTrip = Pick<Trip, 'place' | 'stays'>;

/** Số đêm của chuyến có `days` ngày */
export const nightCount = (days: number) => Math.max(0, days - 1);

/** Nơi ở đêm `night` (đã tính mặc định). undefined nếu không có đêm đó hoặc chưa có nơi ở */
export function stayOf(trip: StayTrip, night: number, days: number): TripPlace | undefined {
  if (night < 0 || night >= nightCount(days)) return undefined;
  return trip.stays?.[night] ?? trip.place;
}

/** Đêm này đặt riêng (không phải lấy từ điểm chính) */
export const ownStay = (trip: StayTrip, night: number) => !!trip.stays?.[night];

/** Ngày `day`: sáng đi từ đâu (nơi ở đêm trước), tối về đâu (nơi ở đêm nay) */
export function dayBases(trip: StayTrip, day: number, days: number): { start?: TripPlace; end?: TripPlace } {
  return { start: stayOf(trip, day - 1, days), end: stayOf(trip, day, days) };
}

const samePlace = (a: TripPlace, b: TripPlace) => Math.abs(a.lat - b.lat) < 1e-5 && Math.abs(a.lng - b.lng) < 1e-5;

/** Nơi ở của ngày, bỏ trùng (sáng đi và tối về cùng một chỗ thì chỉ một) */
export function basesOfDay(trip: StayTrip, day: number, days: number): TripPlace[] {
  const { start, end } = dayBases(trip, day, days);
  const list = [start, end].filter((p): p is TripPlace => !!p);
  return list.filter((p, i) => list.findIndex((q) => samePlace(p, q)) === i);
}

/** Mọi nơi ở của chuyến, bỏ trùng (xem cả chuyến trên bản đồ) */
export function allStays(trip: StayTrip, days: number): TripPlace[] {
  const list = Array.from({ length: nightCount(days) }, (_, n) => stayOf(trip, n, days)).filter((p): p is TripPlace => !!p);
  if (!list.length && trip.place) list.push(trip.place);
  return list.filter((p, i) => list.findIndex((q) => samePlace(p, q)) === i);
}

/** Chỗ để ưu tiên khi tìm địa điểm cho một ngày: nơi ở tối nay, rồi đêm trước, rồi điểm chính */
export function nearOfDay(trip: StayTrip, day: number, days: number): TripPlace | undefined {
  const { start, end } = dayBases(trip, day, days);
  return end ?? start ?? trip.place;
}

/** Chuyến có đổi nơi ở giữa chừng (để AI biết mà tính đường) */
export const hasOwnStays = (trip: StayTrip) => Object.values(trip.stays ?? {}).some(Boolean);
