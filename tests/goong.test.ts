// Tìm địa điểm: có khoá Goong thì gọi Goong, lỗi thì quay về Nominatim. Giả lập fetch, không gọi mạng thật.
import { afterEach, describe, expect, it, vi } from 'vitest';

type Geo = typeof import('../src/lib/geocode');

async function load(key?: string): Promise<Geo> {
  vi.resetModules();
  vi.stubEnv('VITE_GOONG_API_KEY', key ?? '');
  return import('../src/lib/geocode');
}

function mockFetch(handler: (url: URL) => unknown) {
  const calls: URL[] = [];
  vi.stubGlobal('fetch', async (input: string) => {
    const url = new URL(input);
    calls.push(url);
    const body = handler(url);
    if (body instanceof Response) return body;
    return new Response(JSON.stringify(body), { status: 200 });
  });
  return calls;
}

const prediction = {
  description: 'Hồ Xuân Hương, Phường 1, Đà Lạt, Lâm Đồng',
  place_id: 'abc',
  structured_formatting: { main_text: 'Hồ Xuân Hương', secondary_text: 'Phường 1, Đà Lạt, Lâm Đồng' },
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('tìm địa điểm bằng Goong', () => {
  it('gợi ý có tên, địa chỉ, place_id; ưu tiên quanh điểm đến', async () => {
    const g = await load('k');
    const calls = mockFetch(() => ({ status: 'OK', predictions: [prediction] }));
    const r = await g.suggestPlaces('ho xuan huong', undefined, { lat: 11.94, lng: 108.44 });
    expect(r).toEqual([{ name: 'Hồ Xuân Hương', address: 'Phường 1, Đà Lạt, Lâm Đồng', placeId: 'abc' }]);
    expect(calls[0].pathname).toBe('/v2/place/autocomplete');
    expect(calls[0].searchParams.get('api_key')).toBe('k');
    expect(calls[0].searchParams.get('location')).toBe('11.94000,108.44000');
  });

  it('không có kết quả gần điểm đến thì tìm cả nước', async () => {
    const g = await load('k');
    const calls = mockFetch((u) => ({ status: 'OK', predictions: u.searchParams.has('location') ? [] : [prediction] }));
    const r = await g.suggestPlaces('ho xuan huong', undefined, { lat: 21, lng: 105.8 });
    expect(r).toHaveLength(1);
    expect(calls).toHaveLength(2);
  });

  it('chọn gợi ý thì lấy toạ độ từ place detail, nhớ lại lần sau', async () => {
    const g = await load('k');
    const calls = mockFetch(() => ({
      status: 'OK',
      result: { name: 'Hồ Xuân Hương', formatted_address: 'Đà Lạt, Lâm Đồng', geometry: { location: { lat: 11.94, lng: 108.44 } } },
    }));
    const s = { name: 'Hồ Xuân Hương', address: prediction.description, placeId: 'abc' };
    const r = await g.resolveSuggestion(s);
    expect(r).toEqual({ name: 'Hồ Xuân Hương', address: prediction.description, lat: 11.94, lng: 108.44 });
    await g.resolveSuggestion(s);
    expect(calls).toHaveLength(1);
    expect(calls[0].pathname).toBe('/v2/place/detail');
  });

  it('searchPlaces trả kết quả có toạ độ, giới hạn số lượt lấy toạ độ', async () => {
    const g = await load('k');
    const calls = mockFetch((u) =>
      u.pathname.endsWith('autocomplete')
        ? { status: 'OK', predictions: [1, 2, 3, 4].map((i) => ({ ...prediction, place_id: `p${i}` })) }
        : { status: 'OK', result: { name: 'X', formatted_address: 'Y', geometry: { location: { lat: 1, lng: 2 } } } },
    );
    const r = await g.searchPlaces('ho', undefined, undefined, 2);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ lat: 1, lng: 2 });
    expect(calls.filter((c) => c.pathname.endsWith('detail'))).toHaveLength(2);
  });

  it('Goong lỗi (khoá sai) thì tìm bằng Nominatim', async () => {
    const g = await load('k');
    const calls = mockFetch((u) =>
      u.host === 'rsapi.goong.io'
        ? new Response('{"error":{"code":"API_KEY_INVALID"}}', { status: 403 })
        : [{ lat: '11.9', lon: '108.4', name: 'Hồ Xuân Hương', display_name: 'Hồ Xuân Hương, Đà Lạt' }],
    );
    const r = await g.suggestPlaces('ho xuan huong');
    expect(r).toEqual([{ name: 'Hồ Xuân Hương', address: 'Hồ Xuân Hương, Đà Lạt', lat: 11.9, lng: 108.4 }]);
    expect(calls.map((c) => c.host)).toEqual(['rsapi.goong.io', 'nominatim.openstreetmap.org']);
    // Khoá bị từ chối: lần sau không gọi Goong nữa, và thôi gợi ý theo từng chữ gõ
    expect(g.goongUsable()).toBe(false);
    expect(g.searchSource()).toBe('OpenStreetMap');
    await g.suggestPlaces('ho');
    expect(calls.map((c) => c.host)).toEqual(['rsapi.goong.io', 'nominatim.openstreetmap.org', 'nominatim.openstreetmap.org']);
  });

  it('đọc tên một điểm trên bản đồ (reverse geocode)', async () => {
    const g = await load('k');
    mockFetch(() => ({ status: 'OK', results: [{ name: 'Chợ Đà Lạt', formatted_address: 'Chợ Đà Lạt, Phường 1, Đà Lạt' }] }));
    expect(await g.reverseGeocode(11.94, 108.43)).toEqual({ name: 'Chợ Đà Lạt', address: 'Chợ Đà Lạt, Phường 1, Đà Lạt', lat: 11.94, lng: 108.43 });
  });
});

describe('không có khoá Goong', () => {
  it('chỉ gọi Nominatim', async () => {
    const g = await load();
    const calls = mockFetch(() => [{ lat: '1', lon: '2', display_name: 'A, B' }]);
    expect(g.goongEnabled).toBe(false);
    expect(await g.suggestPlaces('a')).toEqual([{ name: 'A', address: 'A, B', lat: 1, lng: 2 }]);
    expect(calls[0].host).toBe('nominatim.openstreetmap.org');
  });
});
