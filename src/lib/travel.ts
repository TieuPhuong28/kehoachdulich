// Thời gian di chuyển giữa các điểm liên tiếp trong một ngày.
// Dùng máy chủ OSRM công cộng (miễn phí, không cần key). Nếu lỗi thì ước tính theo đường chim bay.
import { useEffect, useState } from 'react';

export interface Leg {
  minutes: number;
  km: number;
  /** true = ước tính, không lấy được từ dịch vụ chỉ đường */
  estimated: boolean;
}

interface Point {
  lat: number;
  lng: number;
}

const OSRM = 'https://router.project-osrm.org/route/v1/driving/';
const cache = new Map<string, Leg[]>();

const toKey = (points: Point[]) => points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');

async function fetchLegs(key: string, signal: AbortSignal): Promise<Leg[]> {
  const res = await fetch(`${OSRM}${key}?overview=false`, { signal });
  if (!res.ok) throw new Error(`OSRM ${res.status}`);
  const data = await res.json();
  const legs = data?.routes?.[0]?.legs;
  if (data.code !== 'Ok' || !Array.isArray(legs)) throw new Error('OSRM không có đường');
  return legs.map((l: { duration: number; distance: number }) => ({
    minutes: l.duration / 60,
    km: l.distance / 1000,
    estimated: false,
  }));
}

/** Đường chim bay × 1,4, đi 30 km/h (đường trong phố, đèo). */
export function estimateLegs(points: Point[]): Leg[] {
  const legs: Leg[] = [];
  for (let i = 1; i < points.length; i++) {
    const km = haversineKm(points[i - 1], points[i]) * 1.4;
    legs.push({ km, minutes: (km / 30) * 60, estimated: true });
  }
  return legs;
}

export function haversineKm(a: Point, b: Point) {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * legs[i] là đoạn từ điểm i tới điểm i+1.
 * Trả về undefined khi đang tải.
 */
export function useLegs(points: Point[]): Leg[] | undefined {
  const key = toKey(points);
  const [state, setState] = useState<{ key: string; legs: Leg[] }>();

  useEffect(() => {
    if (points.length < 2) return;
    const hit = cache.get(key);
    if (hit) {
      setState({ key, legs: hit });
      return;
    }
    let alive = true;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    fetchLegs(key, ctrl.signal)
      .then((legs) => {
        cache.set(key, legs);
        return legs;
      })
      .catch(() => estimateLegs(points)) // không lưu bản ước tính, lần sau thử lại
      .then((legs) => alive && setState({ key, legs }))
      .finally(() => clearTimeout(timer));
    return () => {
      alive = false;
      ctrl.abort();
    };
    // points đã nằm trong key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (points.length < 2) return [];
  return state?.key === key ? state.legs : undefined;
}

export function formatKm(km: number) {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km.toLocaleString('vi-VN', { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}

/** Như useLegs nhưng gọi một lần (dùng cho màn Tổng kết). */
export async function legsFor(points: Point[]): Promise<Leg[]> {
  if (points.length < 2) return [];
  const key = toKey(points);
  const hit = cache.get(key);
  if (hit) return hit;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const legs = await fetchLegs(key, ctrl.signal);
    cache.set(key, legs);
    return legs;
  } catch {
    return estimateLegs(points);
  } finally {
    clearTimeout(timer);
  }
}
