// Tìm địa điểm theo tên, chỉ trong Việt Nam.
// Có khoá Goong (VITE_GOONG_API_KEY) thì dùng Goong: dữ liệu Việt Nam sát Google Maps, gợi ý khi gõ.
// Không có khoá, hoặc Goong lỗi, thì dùng Nominatim (OpenStreetMap). Nominatim cho tối đa
// 1 lượt/giây và không cho gợi ý khi gõ, nên lúc đó chỉ tìm khi người dùng bấm "Tìm".
import { goongAutocomplete, goongDetail, goongEnabled, goongReverse, goongUsable } from './goong';

export { goongEnabled, goongUsable };
/** Nguồn dữ liệu đang dùng, để ghi trong lời nhắc "không tìm thấy" */
export const searchSource = () => (goongUsable() ? 'Goong' : 'OpenStreetMap');

type LatLng = { lat: number; lng: number };

export interface SearchResult {
  name: string;
  address: string;
  lat: number;
  lng: number;
}

/** Một dòng gợi ý trong ô tìm. Có placeId (Goong) thì chưa có toạ độ. */
export interface Suggestion {
  name: string;
  address: string;
  placeId?: string;
  lat?: number;
  lng?: number;
}

interface NominatimItem {
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
}

// Nominatim cho phép tối đa 1 lượt/giây: xếp hàng các lượt gọi (khi AI gợi ý nhiều điểm cùng lúc)
let lastCall = Promise.resolve();
function throttle(): Promise<void> {
  const turn = lastCall.then(() => new Promise<void>((r) => setTimeout(r, 1100)));
  const mine = lastCall;
  lastCall = turn;
  return mine;
}

/** Tìm bằng Nominatim. near: ưu tiên kết quả quanh điểm này (khoảng 40 km), không loại kết quả ở xa */
async function nominatimSearch(query: string, signal?: AbortSignal, near?: LatLng): Promise<SearchResult[]> {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    countrycodes: 'vn',
    'accept-language': 'vi',
    limit: '8',
  });
  if (near) {
    const d = 0.4;
    params.set('viewbox', [near.lng - d, near.lat + d, near.lng + d, near.lat - d].map((n) => n.toFixed(4)).join(','));
  }
  await throttle();
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal });
  if (!res.ok) throw new Error(`Lỗi tìm kiếm (${res.status})`);
  const items = (await res.json()) as NominatimItem[];
  return items.map((it) => ({
    name: it.name || it.display_name.split(',')[0],
    address: it.display_name,
    lat: Number(it.lat),
    lng: Number(it.lon),
  }));
}

/**
 * Gợi ý địa điểm cho ô tìm kiếm. Có Goong: gợi ý theo từng chữ gõ, chưa có toạ độ
 * (chọn xong mới gọi resolveSuggestion). Không có Goong: kết quả Nominatim, có sẵn toạ độ.
 */
export async function suggestPlaces(query: string, signal?: AbortSignal, near?: LatLng): Promise<Suggestion[]> {
  if (goongUsable()) {
    try {
      return await goongAutocomplete(query, signal, near);
    } catch (e) {
      if (signal?.aborted) throw e;
      /* Goong lỗi (hết lượt, khoá sai): tìm bằng OpenStreetMap */
    }
  }
  return nominatimSearch(query, signal, near);
}

/** Lấy toạ độ cho một gợi ý */
export async function resolveSuggestion(s: Suggestion): Promise<SearchResult> {
  if (s.lat !== undefined && s.lng !== undefined) return { name: s.name, address: s.address, lat: s.lat, lng: s.lng };
  if (!s.placeId) throw new Error('Gợi ý không có vị trí');
  const p = await goongDetail(s.placeId);
  return { ...p, name: s.name, address: s.address || p.address };
}

/**
 * Tìm và trả về kết quả có toạ độ (cho AI, thời tiết). Có Goong thì lấy toạ độ
 * cho tối đa `limit` gợi ý đầu, mỗi gợi ý tốn thêm một lượt gọi.
 */
export async function searchPlaces(query: string, signal?: AbortSignal, near?: LatLng, limit = 5): Promise<SearchResult[]> {
  const list = (await suggestPlaces(query, signal, near)).slice(0, limit);
  const out: SearchResult[] = [];
  for (const s of list) {
    try {
      out.push(await resolveSuggestion(s));
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }
  return out;
}

/** Lấy tên gần đúng của một điểm trên bản đồ. Trả về undefined nếu lỗi. */
export async function reverseGeocode(lat: number, lng: number): Promise<SearchResult | undefined> {
  if (goongUsable()) {
    try {
      const r = await goongReverse(lat, lng);
      if (r) return r;
    } catch {
      /* dùng Nominatim */
    }
  }
  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      format: 'jsonv2',
      'accept-language': 'vi',
      zoom: '18',
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`);
    if (!res.ok) return undefined;
    const it = (await res.json()) as NominatimItem;
    if (!it.display_name) return undefined;
    return { name: it.name || it.display_name.split(',')[0], address: it.display_name, lat, lng };
  } catch {
    return undefined;
  }
}

/** "Bản Chiềng Đi 1, Xã Vân Hồ, Tỉnh Sơn La, 12345, Việt Nam" → "Vân Hồ, Sơn La" */
export function regionOf(address: string): string {
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/^\d+$/.test(p) && !/^vi[eệ]t nam$/i.test(p));
  return parts
    .slice(-2)
    .map((p) => p.replace(/^(Tỉnh|Thành phố|TP\.?|Huyện|Quận|Thị xã|Xã|Phường|Thị trấn)\s+/i, ''))
    .join(', ');
}
