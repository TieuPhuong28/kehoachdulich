import { useEffect, useRef, useState, type FormEvent } from 'react';
import { addStop } from '../data/repo';
import { reverseGeocode, searchSource, type Suggestion } from '../lib/geocode';
import { usePlaceSearch } from '../lib/usePlaceSearch';
import { parseGoogleMapsLink, resolveGoogleMapsLink } from '../lib/gmaps';

export type AddMode = 'search' | 'link' | 'map';

interface Candidate {
  name: string;
  lat: number;
  lng: number;
  address?: string;
  gmapsUrl?: string;
  /** Giờ điền sẵn (📍 Tôi đang ở đây: giờ hiện tại) */
  time?: string;
  /** Thêm vào là đánh dấu "Đã tới" luôn */
  visited?: boolean;
}

const nowHHMM = () => new Date().toTimeString().slice(0, 5);

/** Lấy vị trí hiện tại của máy. Lỗi thì trả câu giải thích dễ hiểu. */
function currentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Máy này không cho lấy vị trí.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) =>
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? 'App chưa được phép lấy vị trí. Trên iPhone: Cài đặt → Quyền riêng tư & Bảo mật → Dịch vụ định vị → Trang web Safari → chọn "Khi dùng". Rồi thử lại.'
              : 'Chưa lấy được vị trí (sóng GPS yếu?). Ra chỗ thoáng rồi thử lại, hoặc chạm lên bản đồ.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

interface Props {
  tripId: string;
  day: number;
  dayText: string;
  /** Nơi đến của chuyến, để gợi ý ví dụ trong ô tìm */
  destination?: string;
  mode: AddMode;
  setMode: (m: AddMode) => void;
  /** Điểm vừa chạm trên bản đồ (chế độ 'map') */
  picked?: { lat: number; lng: number };
  /** Báo cho bản đồ hiển thị điểm đang chọn */
  onPreview: (p?: { lat: number; lng: number }) => void;
  onClose: () => void;
  /** Ưu tiên kết quả tìm kiếm quanh điểm đến chính */
  near?: { lat: number; lng: number };
  /** Ngày đang thêm là hôm nay: hiện nút 📍 Tôi đang ở đây */
  isToday?: boolean;
}

export default function AddStopPanel({ tripId, day, dayText, destination, mode, setMode, picked, onPreview, onClose, near, isToday }: Props) {
  const [candidate, setCandidate] = useState<Candidate>();
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string>();

  async function hereNow() {
    setLocating(true);
    setLocError(undefined);
    try {
      const p = await currentPosition();
      const r = await reverseGeocode(p.lat, p.lng);
      choose({ name: r?.name ?? 'Chỗ tôi đang ở', lat: p.lat, lng: p.lng, address: r?.address, time: nowHHMM(), visited: true });
    } catch (e) {
      setLocError((e as Error).message);
    } finally {
      setLocating(false);
    }
  }

  // Chạm bản đồ → lấy tên gần đúng của điểm đó
  useEffect(() => {
    if (mode !== 'map' || !picked) return;
    let cancelled = false;
    setCandidate({ name: 'Điểm đã chọn', lat: picked.lat, lng: picked.lng });
    reverseGeocode(picked.lat, picked.lng).then((r) => {
      if (!cancelled && r) setCandidate((c) => (c && c.lat === picked.lat ? { ...c, name: r.name, address: r.address } : c));
    });
    return () => {
      cancelled = true;
    };
  }, [mode, picked]);

  function choose(c: Candidate) {
    setCandidate(c);
    onPreview({ lat: c.lat, lng: c.lng });
  }

  function switchMode(m: AddMode) {
    setMode(m);
    setCandidate(undefined);
    onPreview(undefined);
  }

  return (
    <section className="sheet">
      <div className="sheet-head">
        <strong>Thêm điểm vào {dayText}</strong>
        <button className="btn small" onClick={onClose}>
          Đóng
        </button>
      </div>

      {candidate ? (
        <ConfirmStop
          key={`${candidate.lat},${candidate.lng}`}
          candidate={candidate}
          onBack={() => {
            setCandidate(undefined);
            onPreview(undefined);
          }}
          onSave={async ({ visited, ...c }, time) => {
            await addStop(tripId, day, { ...c, time: time || undefined, visitedAt: visited ? Date.now() : undefined });
            setCandidate(undefined);
            onPreview(undefined);
            onClose();
          }}
        />
      ) : (
        <>
          {isToday && (
            <>
              <button className="btn here-now" onClick={hereNow} disabled={locating}>
                {locating ? 'Đang lấy vị trí…' : '📍 Tôi đang ở đây'}
              </button>
              {locError && <p className="error small">{locError}</p>}
            </>
          )}
          <div className="tabs">
            <button className={mode === 'search' ? 'on' : ''} onClick={() => switchMode('search')}>
              🔎 Tìm
            </button>
            <button className={mode === 'link' ? 'on' : ''} onClick={() => switchMode('link')}>
              🔗 Dán link
            </button>
            <button className={mode === 'map' ? 'on' : ''} onClick={() => switchMode('map')}>
              👆 Chạm
            </button>
          </div>
          {mode === 'search' && <SearchTab onChoose={choose} near={near} destination={destination} onSwitch={switchMode} />}
          {mode === 'link' && <LinkTab onChoose={choose} />}
          {mode === 'map' && <p className="muted">Chạm vào bản đồ ở phía trên để chọn vị trí. Không cần chính xác, kéo bản đồ để tìm cho đúng chỗ.</p>}
        </>
      )}
    </section>
  );
}

function SearchTab({
  onChoose,
  near,
  destination,
  onSwitch,
}: {
  onChoose: (c: Candidate) => void;
  near?: { lat: number; lng: number };
  destination?: string;
  onSwitch: (m: AddMode) => void;
}) {
  const resultRef = useRef<HTMLDivElement>(null);
  const ps = usePlaceSearch(near);
  const results = ps.results;
  const q = ps.query;

  // Bàn phím iPhone che mất kết quả: cuộn cho thấy
  useEffect(() => {
    if (results) requestAnimationFrame(() => resultRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }, [results]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void ps.search();
  }

  async function choose(s: Suggestion) {
    const r = await ps.pick(s);
    if (r) onChoose({ name: s.name, lat: r.lat, lng: r.lng, address: r.address });
  }

  return (
    <>
      <form className="inline" onSubmit={onSubmit}>
        <input
          value={q}
          onChange={(e) => ps.setQuery(e.target.value)}
          placeholder={destination ? `Tên địa điểm ở ${destination}` : 'VD: Hồ Xuân Hương Đà Lạt'}
          enterKeyHint="search"
          autoComplete="off"
        />
        <button className="btn primary" disabled={ps.loading}>
          {ps.loading ? '…' : 'Tìm'}
        </button>
      </form>
      <div ref={resultRef} className="search-feedback">
        {ps.error && <p className="error">{ps.error}</p>}
        {results && results.length === 0 && (
          <div className="notice not-found">
            <span>
              Không tìm thấy <b>"{q.trim()}"</b> trên {searchSource()}. Nơi nhỏ thường chưa có tên trên bản đồ này.
            </span>
            <div className="row wrap">
              <button type="button" className="btn small" onClick={() => onSwitch('link')}>
                🔗 Dán link Google Maps
              </button>
              <button type="button" className="btn small" onClick={() => onSwitch('map')}>
                👆 Chạm lên bản đồ
              </button>
            </div>
          </div>
        )}
      </div>
      <ul className="results">
        {results?.map((r, i) => (
          <li key={r.placeId ?? i}>
            <button onClick={() => choose(r)} disabled={ps.loading}>
              <strong>{r.name}</strong>
              <span className="muted">{r.address}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function LinkTab({ onChoose }: { onChoose: (c: Candidate) => void }) {
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'short' | 'invalid'>('idle');

  async function check(value: string) {
    setText(value);
    if (!value.trim()) return setState('idle');
    if (parseGoogleMapsLink(value).kind === 'short') setState('loading');
    const r = await resolveGoogleMapsLink(value);
    if (r.kind === 'ok') {
      setState('idle');
      onChoose({ name: r.name ?? 'Địa điểm từ Google Maps', lat: r.lat, lng: r.lng, gmapsUrl: r.url });
    } else setState(r.kind);
  }

  async function paste() {
    try {
      check(await navigator.clipboard.readText());
    } catch {
      /* trình duyệt không cho đọc clipboard: người dùng tự dán */
    }
  }

  return (
    <>
      <div className="inline">
        <input value={text} onChange={(e) => check(e.target.value)} placeholder="Dán link Google Maps vào đây" inputMode="url" />
        <button className="btn" onClick={paste}>
          Dán
        </button>
      </div>
      {state === 'loading' && <p className="muted small">Đang đọc link rút gọn…</p>}
      {state === 'short' && (
        <div className="notice">
          Không mở được link rút gọn (mất mạng hoặc dịch vụ đọc link đang lỗi). Thử lại sau, hoặc:
          <ol>
            <li>
              <a href={text.trim().match(/https?:\/\/\S+/)?.[0]} target="_blank" rel="noreferrer">
                Mở link này
              </a>{' '}
              trong Safari (nếu mở ra app Google Maps, chọn "Mở trong trình duyệt").
            </li>
            <li>Chờ trang tải xong, chạm thanh địa chỉ và copy toàn bộ.</li>
            <li>Quay lại đây và dán đè vào ô trên.</li>
          </ol>
        </div>
      )}
      {state === 'invalid' && <p className="error">Không đọc được toạ độ từ link này.</p>}
    </>
  );
}

function ConfirmStop({
  candidate,
  onBack,
  onSave,
}: {
  candidate: Candidate;
  onBack: () => void;
  onSave: (c: Candidate, time: string) => Promise<void>;
}) {
  const [name, setName] = useState(candidate.name);
  const [time, setTime] = useState(candidate.time ?? '');
  useEffect(() => setName(candidate.name), [candidate.name]);

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ...candidate, name: name.trim() || candidate.name }, time);
      }}
    >
      <label>
        Tên địa điểm
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {candidate.address && <p className="muted small">{candidate.address}</p>}
      {candidate.visited && <p className="wish-hint small">📍 Vị trí hiện tại của bạn. Thêm vào sẽ đánh dấu ✓ Đã tới luôn.</p>}
      <label>
        Giờ dự kiến (không bắt buộc)
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <div className="row">
        <button type="button" className="btn" onClick={onBack}>
          Chọn lại
        </button>
        <button type="submit" className="btn primary">
          Thêm vào lịch trình
        </button>
      </div>
    </form>
  );
}
