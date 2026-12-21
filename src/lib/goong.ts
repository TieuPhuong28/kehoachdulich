// Goong (goong.io): dịch vụ bản đồ của Việt Nam, dữ liệu địa điểm sát Google Maps.
// Khoá đọc từ VITE_GOONG_API_KEY (file .env khi chạy trên máy, biến của GitHub Actions khi build).
// Khoá nằm trong app nên cần giới hạn theo tên miền trên account.goong.io → Keys → Giới hạn.
// Tài liệu: https://help.goong.io/kb/rest-api-v2/ (autocomplete, place detail, geocode v2).
// Gói miễn phí khoảng 30.000 lượt/tháng, tối đa 5 lượt/giây.
import type { SearchResult, Suggestion } from './geocode';

const KEY = import.meta.env.VITE_GOONG_API_KEY?.trim();
const BASE = 'https://rsapi.goong.io/v2';

export const goongEnabled = !!KEY;
/** Khoá bị từ chối (sai, hết lượt, sai tên miền): thôi dùng Goong đến khi mở lại app */
let refused = false;
/** Goong đang dùng được */
export const goongUsable = () => goongEnabled && !refused;

// Tối đa 5 lượt/giây: giãn các lượt gọi tối thiểu 220 ms
let last = Promise.resolve();
function throttle(): Promise<void> {
  const mine = last;
  last = last.then(() => new Promise<void>((r) => setTimeout(r, 220)));
  return mine;
}

async function call<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  await throttle();
  signal?.throwIfAborted();
  const q = new URLSearchParams({ ...params, api_key: KEY ?? '' });
  const res = await fetch(`${BASE}/${path}?${q}`, { signal });
  if (res.status === 401 || res.status === 403) refused = true;
  if (!res.ok) throw new Error(`Goong lỗi (${res.status})`);
  const data = (await res.json()) as T & { status?: string };
  if (data.status && data.status !== 'OK' && data.status !== 'ZERO_RESULTS') throw new Error(`Goong: ${data.status}`);
  return data;
}

interface Prediction {
  description: string;
  place_id: string;
  structured_formatting?: { main_text?: string; secondary_text?: string };
}

/** Gợi ý theo chữ đang gõ. near: ưu tiên quanh điểm này (100 km), không có kết quả thì tìm cả nước. */
export async function goongAutocomplete(input: string, signal?: AbortSignal, near?: { lat: number; lng: number }): Promise<Suggestion[]> {
  const ask = async (withNear: boolean) => {
    const params: Record<string, string> = { input, limit: '8' };
    if (withNear && near) {
      params.location = `${near.lat.toFixed(5)},${near.lng.toFixed(5)}`;
      params.radius = '100';
    }
    const data = await call<{ predictions?: Prediction[] }>('place/autocomplete', params, signal);
    return (data.predictions ?? []).map((p) => ({
      name: p.structured_formatting?.main_text || p.description.split(',')[0],
      // Dòng phụ chỉ là địa chỉ (description lặp lại tên ở đầu)
      address: p.structured_formatting?.secondary_text || p.description,
      placeId: p.place_id,
    }));
  };
  const list = await ask(true);
  return list.length || !near ? list : ask(false);
}

const details = new Map<string, SearchResult>();

/** Toạ độ của một gợi ý (mỗi lần gọi tính tiền riêng, nên nhớ lại kết quả) */
export async function goongDetail(placeId: string): Promise<SearchResult> {
  const hit = details.get(placeId);
  if (hit) return hit;
  const data = await call<{
    result?: { name?: string; formatted_address?: string; geometry?: { location?: { lat: number; lng: number } } };
  }>('place/detail', { place_id: placeId });
  const r = data.result;
  const loc = r?.geometry?.location;
  if (!r || !loc) throw new Error('Goong không trả về vị trí');
  const out = { name: r.name || r.formatted_address?.split(',')[0] || 'Địa điểm', address: r.formatted_address ?? '', lat: loc.lat, lng: loc.lng };
  details.set(placeId, out);
  return out;
}

/** Tên và địa chỉ của một điểm trên bản đồ */
export async function goongReverse(lat: number, lng: number): Promise<SearchResult | undefined> {
  const data = await call<{ results?: { name?: string; formatted_address?: string; address?: string }[] }>('geocode', {
    latlng: `${lat},${lng}`,
  });
  const r = data.results?.[0];
  const address = r?.formatted_address || r?.address;
  if (!address) return undefined;
  return { name: r.name || address.split(',')[0], address, lat, lng };
}
