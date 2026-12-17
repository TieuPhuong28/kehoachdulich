// Đọc toạ độ từ link Google Maps, và tạo link mở Google Maps.

export type ParsedLink =
  | { kind: 'ok'; lat: number; lng: number; name?: string }
  | { kind: 'short' } // link rút gọn: cần mở trong Safari để lấy link đầy đủ
  | { kind: 'invalid' };

const SHORT_HOSTS = ['maps.app.goo.gl', 'goo.gl'];

export function parseGoogleMapsLink(text: string): ParsedLink {
  const raw = text.trim().match(/https?:\/\/\S+/)?.[0] ?? text.trim();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { kind: 'invalid' };
  }

  if (SHORT_HOSTS.includes(url.hostname)) return { kind: 'short' };

  const isGoogle = /(^|\.)google\.[a-z.]+$/.test(url.hostname) || url.hostname === 'maps.apple.com';
  if (!isGoogle) return { kind: 'invalid' };

  const full = decodeURIComponent(url.href);
  const name = placeName(url);

  // Ưu tiên toạ độ chính xác của địa điểm: !3d<lat>!4d<lng>
  let m = full.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (m) return ok(m[1], m[2], name);

  // Toạ độ tâm bản đồ: /@lat,lng,zoom
  m = full.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (m) return ok(m[1], m[2], name);

  // Tham số q / query / ll / destination / center = "lat,lng"
  for (const key of ['q', 'query', 'll', 'destination', 'center', 'daddr']) {
    const v = url.searchParams.get(key);
    m = v?.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/) ?? null;
    if (m) return ok(m[1], m[2], name);
  }

  return { kind: 'invalid' };
}

function ok(lat: string, lng: string, name?: string): ParsedLink {
  const la = Number(lat);
  const ln = Number(lng);
  if (Math.abs(la) > 90 || Math.abs(ln) > 180) return { kind: 'invalid' };
  return { kind: 'ok', lat: la, lng: ln, name };
}

function placeName(url: URL): string | undefined {
  const m = url.pathname.match(/\/place\/([^/]+)/);
  if (!m) return undefined;
  const name = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim();
  return name || undefined;
}

/** Link mở chỉ đường trong Google Maps (trên iPhone sẽ mở app Google Maps nếu đã cài). */
export function directionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

/** Link xem địa điểm trong Google Maps. Dùng link gốc nếu người dùng đã dán. */
export function viewUrl(stop: { lat: number; lng: number; name: string; gmapsUrl?: string }): string {
  if (stop.gmapsUrl) return stop.gmapsUrl;
  return `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lng}`;
}

// ---------- Link rút gọn maps.app.goo.gl ----------
// Trình duyệt không tự mở được link rút gọn (Google chặn đọc chéo trang), nên nhờ
// dịch vụ công cộng miễn phí mở hộ: chỉ link được gửi đi, không có gì khác.
// Jina Reader trước (trả "Final URL"), unshorten.me dự phòng (giới hạn số lần mỗi giờ).

const expandCache = new Map<string, Promise<string | undefined>>();

async function fetchText(url: string, ms: number) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    return r.ok ? await r.text() : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/** consent.google.com/ml?continue=<link thật> → link thật */
function unwrapConsent(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname.startsWith('consent.')) return u.searchParams.get('continue') ?? url;
  } catch {
    /* giữ nguyên */
  }
  return url;
}

export function expandShortLink(short: string): Promise<string | undefined> {
  const hit = expandCache.get(short);
  if (hit) return hit;
  const job = (async () => {
    const jina = await fetchText(`https://r.jina.ai/${short}`, 15000);
    const fromJina = jina?.match(/^Final URL:\s*(\S+)/m)?.[1];
    if (fromJina && /google\./.test(fromJina)) return unwrapConsent(fromJina);
    const json = await fetchText(`https://unshorten.me/json/${short}`, 10000);
    try {
      const resolved = json ? (JSON.parse(json).resolved_url as string | undefined) : undefined;
      if (resolved) return unwrapConsent(resolved);
    } catch {
      /* bỏ qua */
    }
    return undefined;
  })();
  expandCache.set(short, job);
  job.then((r) => r === undefined && expandCache.delete(short));
  return job;
}

export type ResolvedLink = (ParsedLink & { kind: 'ok'; url: string }) | { kind: 'short' } | { kind: 'invalid' };

/**
 * Đọc link Google Maps, kể cả link rút gọn. Trả về toạ độ, tên (nếu có) và link để lưu
 * (giữ link người dùng dán để mở lại đúng địa điểm trong Google Maps).
 * kind 'short' = không mở được link rút gọn (mất mạng / dịch vụ trung gian lỗi).
 */
export async function resolveGoogleMapsLink(text: string): Promise<ResolvedLink> {
  const url = text.trim().match(/https?:\/\/\S+/)?.[0] ?? text.trim();
  const first = parseGoogleMapsLink(url);
  if (first.kind === 'ok') return { ...first, url };
  if (first.kind === 'invalid') return first;
  const full = await expandShortLink(url);
  if (!full) return { kind: 'short' };
  const r = parseGoogleMapsLink(full);
  return r.kind === 'ok' ? { ...r, url } : { kind: 'invalid' };
}
