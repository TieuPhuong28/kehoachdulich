// Tìm địa điểm theo tên bằng Nominatim (OpenStreetMap), chỉ trong Việt Nam.
// Chính sách sử dụng: tối đa 1 lượt/giây, nên chỉ gọi khi người dùng bấm "Tìm".

export interface SearchResult {
  name: string;
  address: string;
  lat: number;
  lng: number;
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

/** near: ưu tiên kết quả quanh điểm này (khoảng 40 km), không loại kết quả ở xa */
export async function searchPlaces(query: string, signal?: AbortSignal, near?: { lat: number; lng: number }): Promise<SearchResult[]> {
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

/** Lấy tên gần đúng của một điểm trên bản đồ. Trả về undefined nếu lỗi. */
export async function reverseGeocode(lat: number, lng: number): Promise<SearchResult | undefined> {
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
