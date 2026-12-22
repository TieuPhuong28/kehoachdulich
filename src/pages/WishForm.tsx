import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { KIND_INFO } from '../components/WishList';
import type { WishKind } from '../data/db';
import { addWish, deleteWish, updateWish, useStops, useTrip, useWish, useWishes, type WishInput } from '../data/repo';
import { foodSuggestions } from '../lib/foods';
import { searchSource, type Suggestion } from '../lib/geocode';
import { usePlaceSearch } from '../lib/usePlaceSearch';
import { resolveGoogleMapsLink } from '../lib/gmaps';
import { NotFound } from './TripForm';

const KINDS: WishKind[] = ['place', 'food'];

interface Place {
  lat: number;
  lng: number;
  address?: string;
  gmapsUrl?: string;
}

export default function WishForm() {
  const { id: tripId, wishId } = useParams();
  const editing = !!wishId && wishId !== 'new';
  const trip = useTrip(tripId);
  const wish = useWish(editing ? wishId : undefined);
  const wishes = useWishes(tripId);
  const stops = useStops(tripId);
  const navigate = useNavigate();

  const [kind, setKind] = useState<WishKind>('place');
  const [photo, setPhoto] = useState(false);
  const [name, setName] = useState('');
  const [where, setWhere] = useState('');
  const [notes, setNotes] = useState('');
  const [place, setPlace] = useState<Place>();
  const [loaded, setLoaded] = useState(!editing);
  const [error, setError] = useState<string>();
  const [flash, setFlash] = useState<string>();
  // Khoá nút Lưu trong lúc đang lưu, tránh bấm hai lần ra hai mục giống nhau
  const [saving, setSaving] = useState(false);
  // State chưa kịp đổi nếu hai lần bấm đến cùng lúc, nên giữ thêm một cờ đổi ngay
  const savingRef = useRef(false);

  useEffect(() => {
    if (!editing || loaded || !wish) return;
    setKind(wish.kind);
    setPhoto(!!wish.photo);
    setName(wish.name);
    setWhere(wish.where ?? '');
    setNotes(wish.notes ?? '');
    if (wish.lat !== undefined && wish.lng !== undefined) {
      setPlace({ lat: wish.lat, lng: wish.lng, address: wish.address, gmapsUrl: wish.gmapsUrl });
    }
    setLoaded(true);
  }, [editing, loaded, wish]);

  if (trip === undefined || wishes === undefined || stops === undefined || (editing && wish === undefined)) return null;
  if (!trip || (editing && !wish)) return <NotFound />;
  if (!loaded) return null;

  const back = () => navigate(`/trip/${trip.id}?tab=wish`, { replace: true });
  const taken = new Set(wishes.map((w) => w.name.toLowerCase()));
  const suggestions = foodSuggestions(trip.name, trip.destination).filter((f) => !taken.has(f.toLowerCase()));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!trip) return;
    const n = name.trim();
    if (!n) return setError(kind === 'food' ? 'Hãy nhập tên món.' : 'Hãy nhập tên địa điểm.');
    const input: WishInput = {
      kind,
      photo: kind === 'place' && photo ? true : undefined,
      name: n,
      notes: notes.trim() || undefined,
      where: kind === 'food' ? where.trim() || undefined : undefined,
      lat: kind === 'food' ? undefined : place?.lat,
      lng: kind === 'food' ? undefined : place?.lng,
      address: kind === 'food' ? undefined : place?.address,
      gmapsUrl: kind === 'food' ? undefined : place?.gmapsUrl,
    };
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (editing) await updateWish(wishId, input);
      else await addWish(trip.id, input);
      back();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function quickAdd(food: string) {
    if (!trip) return;
    await addWish(trip.id, { kind: 'food', name: food });
    setFlash(`Đã thêm "${food}"`);
    setTimeout(() => setFlash(undefined), 1800);
  }

  async function onDelete() {
    if (!editing || !confirm(`Xoá "${name}" khỏi Muốn làm?`)) return;
    await deleteWish(wishId);
    back();
  }

  const linkedStop = editing ? stops.find((s) => s.wishId === wishId) : undefined;

  return (
    <div className="page">
      <form className="form" onSubmit={onSubmit}>
        <header className="topbar form-bar">
          <button type="button" className="btn ghost" onClick={back}>
            Huỷ
          </button>
          <h1>{editing ? 'Sửa điều muốn làm' : 'Thêm điều muốn làm'}</h1>
          <button type="submit" className="btn ghost strong" disabled={saving}>
            Lưu
          </button>
        </header>

        <div className="field-group">
          <span className="label">Loại</span>
          <div className="seg">
            {KINDS.map((k) => (
              <button key={k} type="button" className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>
                {KIND_INFO[k].icon} {KIND_INFO[k].label}
              </button>
            ))}
          </div>
        </div>

        <label>
          {kind === 'food' ? 'Tên món' : 'Tên địa điểm'}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={kind === 'food' ? 'Cá suối nướng' : photo ? 'Cầu kính Bạch Long' : 'Bản Hua Tạt'}
            autoFocus={!editing}
          />
        </label>

        {kind === 'place' && (
          <label className="check-line">
            <input type="checkbox" checked={photo} onChange={(e) => setPhoto(e.target.checked)} />
            <span>📸 Chỗ chụp ảnh, check-in</span>
          </label>
        )}

        {kind === 'food' ? (
          <label>
            Ăn ở đâu (không bắt buộc)
            <input value={where} onChange={(e) => setWhere(e.target.value)} placeholder="Tên quán, chợ…" />
          </label>
        ) : (
          <PlacePicker name={name} place={place} setPlace={setPlace} setName={setName} />
        )}
        {linkedStop && (
          <p className="muted small">
            Đã xếp vào lịch trình ngày {linkedStop.day + 1}. Đổi tên hoặc vị trí ở đây thì điểm trong lịch trình cũng đổi theo.
          </p>
        )}

        <label>
          Ghi chú
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ai giới thiệu, giá tham khảo, giờ đẹp nhất…" />
        </label>

        {!editing && kind === 'food' && suggestions.length > 0 && (
          <div className="field-group">
            <span className="label">Món nổi tiếng ở đây, chạm để thêm ngay:</span>
            <div className="chips">
              {suggestions.map((f) => (
                <button key={f} type="button" className="chip-add" onClick={() => quickAdd(f)}>
                  + {f}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && <p className="error">{error}</p>}
        <button className="btn primary" type="submit" disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu'}
        </button>
        {editing && (
          <button className="btn danger" type="button" onClick={onDelete}>
            Xoá khỏi Muốn làm
          </button>
        )}
      </form>
      {flash && <div className="toast">{flash}</div>}
    </div>
  );
}

/** Vị trí cho điểm đến / check-in: tìm theo tên hoặc dán link Google Maps. Không bắt buộc. */
function PlacePicker({
  name,
  place,
  setPlace,
  setName,
}: {
  name: string;
  place?: Place;
  setPlace: (p?: Place) => void;
  setName: (n: string) => void;
}) {
  const [mode, setMode] = useState<'search' | 'link'>('search');
  const ps = usePlaceSearch();
  const { query, setQuery, results, loading: busy } = ps;
  const [msg, setMsg] = useState<string>();

  async function search() {
    const q = (query || name).trim();
    if (!q) return setMsg('Gõ tên địa điểm để tìm.');
    setMsg(undefined);
    await ps.search(q);
  }

  async function choose(s: Suggestion) {
    const r = await ps.pick(s);
    if (!r) return;
    setPlace({ lat: r.lat, lng: r.lng, address: r.address });
    if (!name.trim()) setName(s.name);
  }

  const notice =
    msg ??
    ps.error ??
    (mode === 'search' && results && !results.length ? `Không tìm thấy trên ${searchSource()}. Thử dán link Google Maps.` : undefined);

  async function fromLink(text: string) {
    setMsg('Đang đọc link…');
    const r = await resolveGoogleMapsLink(text);
    if (r.kind === 'ok') {
      setPlace({ lat: r.lat, lng: r.lng, gmapsUrl: r.url });
      if (!name.trim() && r.name) setName(r.name);
      setMsg(undefined);
    } else if (r.kind === 'short') {
      setMsg('Không mở được link rút gọn. Thử lại sau, hoặc mở link trong Safari, copy link đầy đủ trên thanh địa chỉ rồi dán vào đây.');
    } else setMsg('Không đọc được vị trí từ link này.');
  }

  if (place) {
    return (
      <div className="field-group">
        <span className="label">Vị trí</span>
        <div className="place-picked">
          <span className="grow small">
            📍 {place.address ?? `${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}`}
          </span>
          <button type="button" className="btn small" onClick={() => setPlace(undefined)}>
            Đổi
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="field-group">
      <span className="label">Vị trí (không bắt buộc, cần có để xếp vào lịch trình)</span>
      <div className="seg">
        <button type="button" className={mode === 'search' ? 'on' : ''} onClick={() => setMode('search')}>
          Tìm tên
        </button>
        <button type="button" className={mode === 'link' ? 'on' : ''} onClick={() => setMode('link')}>
          Link Google Maps
        </button>
      </div>
      {mode === 'search' ? (
        <div className="inline">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={name || 'Tên địa điểm'}
            autoComplete="off"
            enterKeyHint="search"
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), search())}
          />
          <button type="button" className="btn primary" onClick={search} disabled={busy}>
            {busy ? '…' : 'Tìm'}
          </button>
        </div>
      ) : (
        <div className="inline">
          <input placeholder="Dán link Google Maps" onChange={(e) => e.target.value && fromLink(e.target.value)} />
          <button
            type="button"
            className="btn"
            onClick={async () => {
              try {
                fromLink(await navigator.clipboard.readText());
              } catch {
                setMsg('Không đọc được bộ nhớ tạm, hãy dán vào ô bên trái.');
              }
            }}
          >
            Dán
          </button>
        </div>
      )}
      {notice && <p className="notice">{notice}</p>}
      {mode === 'search' && !!results?.length && (
        <ul className="results">
          {results.map((r, i) => (
            <li key={r.placeId ?? i}>
              <button type="button" disabled={busy} onClick={() => choose(r)}>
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
