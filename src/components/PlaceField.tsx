import { useState } from 'react';
import type { TripPlace } from '../data/db';
import { regionOf, reverseGeocode, searchSource, type Suggestion } from '../lib/geocode';
import { usePlaceSearch } from '../lib/usePlaceSearch';
import { resolveGoogleMapsLink, viewUrl } from '../lib/gmaps';

/**
 * 📍 Điểm đến chính: dán link Google Maps (kể cả link rút gọn maps.app.goo.gl)
 * hoặc gõ tên để tìm. onPicked trả thêm "vùng" (vd. "Vân Hồ, Sơn La") để điền ô Điểm đến.
 */
export default function PlaceField({
  value,
  onChange,
  label = '📍 Điểm đến chính (nơi ở hoặc trung tâm nơi đến, không bắt buộc)',
  near,
  autoFocus,
}: {
  value?: TripPlace;
  onChange: (place: TripPlace | undefined, region?: string) => void;
  label?: string;
  /** Ưu tiên kết quả quanh chỗ này */
  near?: { lat: number; lng: number };
  autoFocus?: boolean;
}) {
  const ps = usePlaceSearch(near);
  const text = ps.query;
  const setText = ps.setQuery;
  const [linkBusy, setBusy] = useState(false);
  const busy = linkBusy || ps.loading;
  const [msg, setMsg] = useState<string>();
  const results = ps.results;

  async function fromLink(raw: string) {
    setBusy(true);
    setMsg('Đang đọc link…');
    const r = await resolveGoogleMapsLink(raw);
    if (r.kind !== 'ok') {
      setBusy(false);
      setMsg(
        r.kind === 'short'
          ? 'Không mở được link rút gọn (mất mạng hoặc dịch vụ đọc link đang lỗi). Thử lại sau, hoặc gõ tên để tìm.'
          : 'Không đọc được vị trí từ link này.',
      );
      return;
    }
    const near = await reverseGeocode(r.lat, r.lng);
    setBusy(false);
    setMsg(undefined);
    ps.clear();
    onChange(
      { name: r.name ?? near?.name ?? 'Điểm đến chính', lat: r.lat, lng: r.lng, address: near?.address, gmapsUrl: r.url },
      near ? regionOf(near.address) : undefined,
    );
  }

  async function submit(raw = text) {
    const t = raw.trim();
    if (!t) return;
    if (/https?:\/\//.test(t)) return fromLink(t);
    setMsg(undefined);
    await ps.search(t);
  }

  async function choose(s: Suggestion) {
    const r = await ps.pick(s);
    if (!r) return;
    ps.clear();
    onChange({ name: s.name, lat: r.lat, lng: r.lng, address: r.address }, regionOf(r.address));
  }

  const notice =
    msg ??
    ps.error ??
    (results && !results.length ? `Không tìm thấy trên ${searchSource()}. Homestay, quán nhỏ thì dán link Google Maps sẽ chính xác hơn.` : undefined);

  if (value) {
    return (
      <div className="field-group">
        <span className="label">📍 Điểm đến chính</span>
        <div className="place-picked">
          <span className="grow">
            <b>{value.name}</b>
            {value.address && <span className="muted small block">{value.address}</span>}
          </span>
          <a className="btn small" href={viewUrl(value)} target="_blank" rel="noreferrer">
            Xem
          </a>
          <button type="button" className="btn small" onClick={() => onChange(undefined)}>
            Bỏ
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="field-group">
      <span className="label">{label}</span>
      <div className="inline">
        <input
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            // Dán link thì đọc luôn, không cần bấm Tìm
            const pasted = e.clipboardData.getData('text');
            if (/https?:\/\//.test(pasted)) {
              e.preventDefault();
              setText(pasted);
              submit(pasted);
            }
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), submit())}
          placeholder="Dán link Google Maps hoặc gõ tên"
          autoComplete="off"
          enterKeyHint="search"
        />
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={async () => {
            try {
              const clip = await navigator.clipboard.readText();
              setText(clip);
              submit(clip);
            } catch {
              setMsg('Không đọc được bộ nhớ tạm, hãy dán vào ô bên trái.');
            }
          }}
        >
          Dán
        </button>
        <button type="button" className="btn primary" disabled={busy || !text.trim()} onClick={() => submit()}>
          {busy ? '…' : 'Tìm'}
        </button>
      </div>
      {notice && <p className="notice">{notice}</p>}
      {!!results?.length && (
        <ul className="results">
          {results.map((r, i) => (
            <li key={r.placeId ?? i}>
              <button type="button" disabled={ps.loading} onClick={() => choose(r)}>
                <strong>{r.name}</strong>
                <span className="muted">{r.address}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
