import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { dayColor } from '../components/MapView';
import { addStop, dayCount, dayLabel, formatMinutes, saveExpense, setDayNote, useStops, useTrip, useWishes } from '../data/repo';
import { shortVND } from '../lib/money';
import { STOP_KINDS, kindInfo } from '../lib/stopKinds';
import { AiError, hasAiKey } from '../lib/ai';
import type { SearchResult } from '../lib/geocode';
import { usePlaceSearch } from '../lib/usePlaceSearch';
import { INTERESTS, PACES, locate, planItinerary, type AiDay, type Located, type Pace } from '../lib/aiTravel';
import { useTripWeather } from '../lib/weather';
import { NotFound } from './TripForm';

/** Kết quả AI kèm trạng thái tìm vị trí và lựa chọn của người dùng */
interface Row {
  key: string;
  day: number;
  stop: AiDay['stops'][number];
  loc?: Located | null; // undefined = đang tìm, null = không tìm được
  on: boolean;
}

export default function AiPlan() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const trip = useTrip(id);
  const stops = useStops(id);
  const wishes = useWishes(id);
  const navigate = useNavigate();
  const days = trip ? dayCount(trip.startDate, trip.endDate) : 0;
  const weather = useTripWeather(
    trip && stops ? trip.startDate : undefined,
    Array.from({ length: days }, (_, d) => (stops ?? []).filter((s) => s.day === d).map((s) => ({ lat: s.lat, lng: s.lng }))),
    trip?.destination,
    trip?.place,
  );

  const [chosen, setChosen] = useState<number[]>();
  const [pace, setPace] = useState<Pace>('normal');
  const [interests, setInterests] = useState<string[]>([]);
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [plan, setPlan] = useState<AiDay[]>();
  const [rows, setRows] = useState<Row[]>([]);
  const [useNotes, setUseNotes] = useState(true);
  const [usePrices, setUsePrices] = useState(true);
  const [saving, setSaving] = useState(false);

  if (trip === undefined || stops === undefined || wishes === undefined) return null;
  if (!trip) return <NotFound />;

  // Mặc định: ngày được chọn từ lịch trình, không thì các ngày chưa có điểm, không thì cả chuyến
  const empty = Array.from({ length: days }, (_, d) => d).filter((d) => !stops.some((s) => s.day === d));
  const fromUrl = params.get('day');
  const selected = chosen ?? (fromUrl !== null ? [Number(fromUrl)] : empty.length ? empty : Array.from({ length: days }, (_, d) => d));
  const back = () => navigate(`/trip/${trip.id}`, { replace: true });

  async function run() {
    if (!trip || !stops || !wishes) return;
    setBusy(true);
    setError(undefined);
    setPlan(undefined);
    try {
      const result = await planItinerary({ trip, stops, wishes, weather: weather.days }, { days: [...selected].sort(), pace, interests, request });
      if (!result.length) throw new AiError('AI không đưa ra được lịch trình. Thử lại, hoặc ghi rõ hơn ở "Yêu cầu thêm".');
      setPlan(result);
      const list: Row[] = result.flatMap((d) => d.stops.map((s, i) => ({ key: `${d.day}-${i}`, day: d.day, stop: s, on: true })));
      setRows(list);
      // Tìm vị trí thật lần lượt (OpenStreetMap cho 1 lượt/giây)
      const base = trip.place ?? (stops[0] ? { lat: stops[0].lat, lng: stops[0].lng } : undefined);
      for (const r of list) {
        const loc = (await locate(r.stop.name, r.stop, base)) ?? null;
        setRows((prev) => prev.map((x) => (x.key === r.key ? { ...x, loc, on: x.on && !!loc } : x)));
      }
    } catch (e) {
      setError(e instanceof AiError ? e.message : 'Có lỗi khi hỏi AI. Thử lại nhé.');
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!trip || !plan) return;
    setSaving(true);
    for (const r of rows) {
      if (!r.on || !r.loc) continue;
      const s = r.stop;
      const kind = STOP_KINDS_IDS.has(s.kind ?? '') ? s.kind : undefined;
      const stopId = await addStop(trip.id, r.day, {
        kind,
        name: s.name.trim(),
        lat: r.loc.lat,
        lng: r.loc.lng,
        address: r.loc.address,
        time: /^\d{2}:\d{2}$/.test(s.time ?? '') ? s.time : undefined,
        stayMinutes: s.stayMinutes && s.stayMinutes > 0 ? s.stayMinutes : undefined,
        notes: s.note?.trim() || undefined,
        caution: [s.caution?.trim(), !r.loc.found && 'Vị trí do AI ước đoán, kiểm tra lại trên Google Maps.'].filter(Boolean).join(' ') || undefined,
        foods: s.foods?.filter((f) => f.trim()).length ? s.foods.filter((f) => f.trim()) : undefined,
      });
      // Chi phí dự kiến theo giá AI ước tính: giữa khoảng × số người
      const price = priceOf(s);
      if (usePrices && price && price.max > 0) {
        const people = trip.people ?? 1;
        await saveExpense(trip.id, {
          category: kind === 'food' || kind === 'cafe' ? 'food' : kind === 'shop' ? 'shopping' : 'ticket',
          title: s.name.trim(),
          planned: Math.round(((price.min + price.max) / 2) * people / 1000) * 1000,
          day: r.day,
          stopId,
          notes: `AI ước tính ${priceText(price)}/người${people > 1 ? ` × ${people} người` : ''}`,
        });
      }
    }
    if (useNotes) {
      for (const d of plan) {
        if (!d.dayNote?.trim()) continue;
        const old = trip.dayNotes?.[d.day]?.trim();
        await setDayNote(trip.id, d.day, old ? `${old}\n${d.dayNote.trim()}` : d.dayNote.trim());
      }
    }
    back();
  }

  const loading = rows.some((r) => r.loc === undefined);
  const count = rows.filter((r) => r.on && r.loc).length;

  return (
    <div className="page">
      <header className="topbar form-bar">
        <button type="button" className="btn ghost" onClick={back}>
          Huỷ
        </button>
        <h1>✨ AI lên lịch trình</h1>
        <span />
      </header>

      {!hasAiKey() ? (
        <div className="empty">
          <p>Chưa có API key cho AI.</p>
          <p className="muted">Lấy key Gemini miễn phí rồi dán vào Cài đặt, chỉ mất khoảng 1 phút.</p>
          <Link to="/settings" className="btn primary">
            Mở Cài đặt
          </Link>
        </div>
      ) : (
        <div className="form">
          <div className="field-group">
            <span className="label">Lên lịch cho ngày</span>
            <div className="chips">
              {Array.from({ length: days }, (_, d) => {
                const on = selected.includes(d);
                const n = stops.filter((s) => s.day === d).length;
                return (
                  <button
                    key={d}
                    type="button"
                    className={`chip-toggle${on ? ' on' : ''}`}
                    aria-pressed={on}
                    onClick={() => setChosen(on ? selected.filter((x) => x !== d) : [...selected, d])}
                  >
                    Ngày {d + 1} · {dayLabel(trip.startDate, d)}
                    {n > 0 && <span className="muted"> · {n} điểm</span>}
                  </button>
                );
              })}
            </div>
            <span className="muted small">Ngày đã có điểm thì AI chỉ thêm điểm mới, không xoá điểm cũ.</span>
          </div>

          <div className="field-group">
            <span className="label">Nhịp độ</span>
            <div className="seg">
              {PACES.map((p) => (
                <button key={p.id} type="button" className={pace === p.id ? 'on' : ''} aria-pressed={pace === p.id} onClick={() => setPace(p.id)}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <span className="label">Gia đình thích</span>
            <div className="chips">
              {INTERESTS.map((it) => {
                const on = interests.includes(it);
                return (
                  <button
                    key={it}
                    type="button"
                    className={`chip-toggle${on ? ' on' : ''}`}
                    aria-pressed={on}
                    onClick={() => setInterests(on ? interests.filter((x) => x !== it) : [...interests, it])}
                  >
                    {it}
                  </button>
                );
              })}
            </div>
          </div>

          <label>
            Yêu cầu thêm (không bắt buộc)
            <textarea
              rows={2}
              value={request}
              onChange={(e) => setRequest(e.target.value)}
              placeholder="Ví dụ: tự lái ô tô, không đi đường quá xấu, muốn ngắm hoàng hôn…"
            />
          </label>

          {!trip.place && !trip.destination && (
            <p className="notice">Chuyến đi chưa có nơi đến. Vào "Sửa" chuyến đi để thêm điểm đến chính, AI sẽ gợi ý chính xác hơn.</p>
          )}

          <button className="btn primary" onClick={run} disabled={busy || !selected.length}>
            {busy && !plan ? 'AI đang nghĩ… (thường vài giây)' : plan ? '↻ Hỏi lại' : '✨ Nhờ AI lên lịch'}
          </button>
          {error && <p className="error">{error}</p>}

          {plan && (
            <>
              {plan.map((d) => (
                <section key={d.day} className="card ai-day">
                  <h3 style={{ color: dayColor(d.day) }}>
                    Ngày {d.day + 1} · {dayLabel(trip.startDate, d.day)}
                  </h3>
                  {d.dayNote && <p className="day-note static">⚠ {d.dayNote}</p>}
                  <ul>
                    {rows
                      .filter((r) => r.day === d.day)
                      .map((r) => (
                        <li key={r.key} className={r.on ? '' : 'off'}>
                          <label className="ai-stop">
                            <input
                              type="checkbox"
                              checked={r.on}
                              disabled={!r.loc}
                              title={r.loc ? undefined : 'Chưa có vị trí: bấm "🔍 Chọn vị trí" bên dưới'}
                              onChange={(e) => setRows((prev) => prev.map((x) => (x.key === r.key ? { ...x, on: e.target.checked } : x)))}
                            />
                            <span className="grow">
                              <b>
                                {r.stop.time && <span className="muted">{r.stop.time} · </span>}
                                {r.stop.kind && STOP_KINDS_IDS.has(r.stop.kind) && `${kindInfo(r.stop.kind).icon} `}
                                {r.stop.name}
                              </b>
                              {r.stop.note && <span className="small block">{r.stop.note}</span>}
                              {r.stop.caution && <span className="small block warn-text">⚠ {r.stop.caution}</span>}
                              {!!r.stop.foods?.length && <span className="small block food-text">🍜 {r.stop.foods.join(', ')}</span>}
                              {priceOf(r.stop) && (
                                <span className="small block price-text">
                                  💰 {priceOf(r.stop)!.max === 0 ? 'Miễn phí' : `~${priceText(priceOf(r.stop)!)}/người`}
                                  <span className="muted"> · AI ước tính</span>
                                </span>
                              )}
                              <span className="small block muted">
                                {r.stop.stayMinutes ? `ở ${formatMinutes(r.stop.stayMinutes)} · ` : ''}
                                {r.loc === undefined
                                  ? 'đang tìm vị trí…'
                                  : r.loc === null
                                    ? '✗ chưa tìm được vị trí, chọn vị trí để thêm'
                                    : r.loc.found
                                      ? '📍 có trên bản đồ'
                                      : '≈ vị trí AI ước đoán, nên kiểm tra lại'}
                              </span>
                            </span>
                          </label>
                          {r.loc === null && (
                            <LocationPicker
                              initial={r.stop.name}
                              near={trip.place}
                              onPick={(p) =>
                                setRows((prev) =>
                                  prev.map((x) => (x.key === r.key ? {
                                          ...x,
                                          stop: /\s(hoặc|hay)\s/i.test(x.stop.name) ? { ...x.stop, name: p.name } : x.stop,
                                          loc: { lat: p.lat, lng: p.lng, address: p.address, found: true },
                                          on: true,
                                        } : x)),
                                )
                              }
                            />
                          )}
                        </li>
                      ))}
                  </ul>
                </section>
              ))}
              {plan.some((d) => d.dayNote) && (
                <label className="check-line">
                  <input type="checkbox" checked={useNotes} onChange={(e) => setUseNotes(e.target.checked)} />
                  Ghi các lưu ý ngày vào "Lưu ý trong ngày"
                </label>
              )}
              {rows.some((r) => (priceOf(r.stop)?.max ?? 0) > 0) && (
                <label className="check-line">
                  <input type="checkbox" checked={usePrices} onChange={(e) => setUsePrices(e.target.checked)} />
                  Ghi giá ước tính vào Chi phí (khoản dự kiến{(trip.people ?? 1) > 1 ? `, × ${trip.people} người` : ''}
                  {aiTotal(rows, trip.people) > 0 && ` ≈ ${shortVND(aiTotal(rows, trip.people))}`})
                </label>
              )}
              <p className="muted small">AI có thể nhầm, giá chỉ là ước tính. Kiểm tra lại giờ mở cửa, giá vé, đường đi trước khi đi.</p>
              <button className="btn primary" onClick={save} disabled={loading || saving || !count}>
                {loading ? 'Đang tìm vị trí trên bản đồ…' : `Thêm ${count} điểm vào lịch trình`}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const STOP_KINDS_IDS = new Set<string>(STOP_KINDS.map((k) => k.id));

/** Khoảng giá AI trả về, đã sửa nếu ngược / âm / vô lý (trên 5 triệu một người) */
function priceOf(s: AiDay['stops'][number]): { min: number; max: number } | undefined {
  const a = Number(s.priceMin);
  const b = Number(s.priceMax);
  if (!Number.isFinite(a) && !Number.isFinite(b)) return undefined;
  const lo = Math.max(0, Math.min(Number.isFinite(a) ? a : b, Number.isFinite(b) ? b : a));
  const hi = Math.max(0, Number.isFinite(a) ? a : 0, Number.isFinite(b) ? b : 0);
  if (hi > 5_000_000) return undefined;
  return { min: lo, max: hi };
}
const priceText = (p: { min: number; max: number }) => (p.min === p.max || !p.min ? shortVND(p.max) : `${shortVND(p.min)}–${shortVND(p.max)}`);

/** Tổng dự kiến nếu ghi giá AI cho các điểm đang chọn */
function aiTotal(rows: Row[], people = 1) {
  return rows
    .filter((r) => r.on && r.loc)
    .reduce((sum, r) => {
      const p = priceOf(r.stop);
      return p && p.max > 0 ? sum + Math.round(((p.min + p.max) / 2) * people / 1000) * 1000 : sum;
    }, 0);
}

/** Tự tìm vị trí cho điểm AI gợi ý mà app không tìm thấy */
function LocationPicker({ initial, near, onPick }: { initial: string; near?: { lat: number; lng: number }; onPick: (p: SearchResult) => void }) {
  const [open, setOpen] = useState(false);
  const ps = usePlaceSearch(near);
  const { query: q, setQuery: setQ, results, loading: busy } = ps;

  function search(text = q) {
    void ps.search(text);
  }

  if (!open)
    return (
      <div className="loc-fix">
        <button type="button" className="btn tiny" onClick={() => {
            const first = initial.split(/\s+(?:hoặc|hay)\s+/i)[0];
            setOpen(true);
            setQ(first);
            search(first);
          }}>
          🔍 Chọn vị trí
        </button>
      </div>
    );
  return (
    <>
      <div className="loc-fix">
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} autoComplete="off" placeholder="Tên địa điểm" />
        <button type="button" className="btn tiny" onClick={() => search()} disabled={busy}>
          {busy ? 'Đang tìm…' : 'Tìm'}
        </button>
      </div>
      {ps.error && <p className="error small">{ps.error}</p>}
      {results && (
        <ul className="loc-results">
          {results.length ? (
            results.slice(0, 5).map((p, i) => (
              <li key={i}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const r = await ps.pick(p);
                    if (r) onPick({ ...r, name: p.name });
                  }}
                >
                  <b>{p.name}</b>
                  {p.address && <span className="small block muted">{p.address}</span>}
                </button>
              </li>
            ))
          ) : (
            <li className="small muted">Không thấy. Thử gõ tên ngắn hơn, ví dụ "Bến xe Mỹ Đình".</li>
          )}
        </ul>
      )}
    </>
  );
}
