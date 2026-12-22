// ✨ AI xếp ngày: gợi ý đưa các mục Muốn làm (đã có vị trí) vào ngày có các điểm gần nhau.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { wishInfo } from '../components/WishList';
import { dayCount, dayLabel, scheduleWishes, useStops, useTrip, useWishes } from '../data/repo';
import { AiError, hasAiKey } from '../lib/ai';
import { arrangeWishes } from '../lib/aiTravel';
import { arrangeCandidates, kmText, nearestOfDay, nearestStop, type ArrangePick } from '../lib/arrange';
import { dayBases } from '../lib/stays';
import { NotFound } from './TripForm';

export default function AiArrange() {
  const { id } = useParams();
  const trip = useTrip(id);
  const stops = useStops(id);
  const wishes = useWishes(id);
  const navigate = useNavigate();
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [picks, setPicks] = useState<ArrangePick[]>();
  /** Ngày người dùng chọn lại cho từng mục (mặc định theo AI); -1 = để sau */
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [added, setAdded] = useState<Set<string>>(new Set());

  if (trip === undefined || stops === undefined || wishes === undefined) return null;
  if (!trip) return <NotFound />;
  const days = dayCount(trip.startDate, trip.endDate);
  const { todo, noPlace } = arrangeCandidates(wishes, stops);
  const back = () => navigate(`/trip/${trip.id}?tab=wish`, { replace: true });

  async function run() {
    if (!trip || !stops || !wishes) return;
    setBusy(true);
    setError(undefined);
    try {
      setPicks(await arrangeWishes({ trip, stops, wishes }, todo, request));
      setChosen({});
      setAdded(new Set());
    } catch (e) {
      setError(e instanceof AiError ? e.message : 'Có lỗi khi hỏi AI. Thử lại nhé.');
    } finally {
      setBusy(false);
    }
  }

  const dayOf = (p: ArrangePick) => {
    const c = chosen[p.wish.id];
    return c === undefined ? p.day : c < 0 ? undefined : c;
  };
  // Mục đã thêm (hoặc đã được xếp ở nơi khác trong lúc xem) thì không thêm lại
  const inPlan = new Set(stops.map((s) => s.wishId));
  const isAdded = (p: ArrangePick) => added.has(p.wish.id) || inPlan.has(p.wish.id);

  async function add(list: ArrangePick[]) {
    const plan = list
      .filter((p) => !isAdded(p) && dayOf(p) !== undefined)
      .map((p) => {
        const day = dayOf(p)!;
        return { id: p.wish.id, day, after: nearestStop(p.wish, stops!, day)?.stop.id };
      });
    if (!plan.length) return;
    await scheduleWishes(plan);
    setAdded((s) => new Set([...s, ...plan.map((p) => p.id)]));
  }

  const groups = picks
    ? [...Array.from({ length: days }, (_, d) => d), undefined].map((d) => ({ day: d, list: picks.filter((p) => dayOf(p) === d) })).filter((g) => g.list.length)
    : [];
  const waiting = picks?.filter((p) => !isAdded(p) && dayOf(p) !== undefined) ?? [];

  return (
    <div className="page">
      <header className="topbar form-bar">
        <button type="button" className="btn ghost" onClick={back}>
          {added.size ? 'Xong' : 'Huỷ'}
        </button>
        <h1>✨ AI xếp ngày</h1>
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
          <p className="muted">
            AI xếp các mục Muốn làm chưa có trong lịch trình vào từng ngày, sao cho mỗi ngày đi những điểm gần nhau. Bạn xem lại rồi bấm Thêm để đưa vào lịch
            trình.
          </p>
          {todo.length === 0 ? (
            <p className="empty muted">Không còn mục nào có vị trí mà chưa xếp vào lịch trình.</p>
          ) : (
            <>
              <label>
                Yêu cầu thêm (không bắt buộc)
                <textarea rows={2} value={request} onChange={(e) => setRequest(e.target.value)} placeholder="Ví dụ: ngày 2 đi nhẹ nhàng, chỗ chụp ảnh để sáng sớm…" />
              </label>
              <button className="btn primary" onClick={run} disabled={busy}>
                {busy ? 'AI đang xếp… (khoảng 10–30 giây)' : picks ? '↻ Xếp lại' : `✨ Xếp ${todo.length} mục vào ngày`}
              </button>
            </>
          )}
          {noPlace.length > 0 && (
            <p className="muted small">
              Chưa có vị trí nên không xếp: {noPlace.map((w) => w.name).join(', ')}. Mở mục đó để thêm vị trí (quán, địa chỉ) nếu muốn xếp.
            </p>
          )}
          {error && <p className="error">{error}</p>}

          {picks && waiting.length > 1 && (
            <button className="btn" onClick={() => add(waiting)}>
              + Thêm tất cả ({waiting.length}) vào lịch trình
            </button>
          )}

          {groups.map(({ day, list }) => {
            const left = list.filter((p) => !isAdded(p));
            const empty = day !== undefined && !stops.some((s) => s.day === day);
            return (
              <section key={day ?? 'later'} className="arrange-day">
                <div className="row between">
                  <h2>
                    {day === undefined ? 'Để sau' : `Ngày ${day + 1}`}
                    <span className="muted small"> {day === undefined ? 'xa các ngày khác' : `${dayLabel(trip.startDate, day)}${empty ? ' · ngày trống' : ''}`}</span>
                  </h2>
                  {day !== undefined && left.length > 1 && (
                    <button className="pill action" onClick={() => add(left)}>
                      + Thêm cả ngày
                    </button>
                  )}
                </div>
                <ul className="card wishes ideas">
                  {list.map((p) => {
                    const d = dayOf(p);
                    const n = d === undefined ? nearestStop(p.wish, stops) : undefined;
                    const near = n ? { name: n.stop.name, km: n.km, home: false } : d !== undefined ? nearestOfDay(p.wish, stops, d, dayBases(trip, d, days)) : undefined;
                    const done = isAdded(p);
                    return (
                      <li key={p.wish.id}>
                        <span className="idea-icon">{wishInfo(p.wish).icon}</span>
                        <span className="wish-text wrap">
                          <b>{p.wish.name}</b>
                          <span className="meta">
                            {p.why}
                            {near && ` · cách ${near.home ? 'nơi ở ' : ''}${near.name} ${kmText(near.km)}${n ? ` (Ngày ${n.stop.day + 1})` : ''}`}
                          </span>
                        </span>
                        {done ? (
                          <span className="pill">✓ Đã thêm</span>
                        ) : (
                          <span className="arrange-acts">
                            <select
                              className="pill action pill-select"
                              value={d ?? -1}
                              aria-label={`Ngày cho ${p.wish.name}`}
                              onChange={(e) => setChosen((c) => ({ ...c, [p.wish.id]: Number(e.target.value) }))}
                            >
                              {Array.from({ length: days }, (_, i) => (
                                <option key={i} value={i}>
                                  Ngày {i + 1}
                                </option>
                              ))}
                              <option value={-1}>Để sau</option>
                            </select>
                            {d !== undefined && (
                              <button className="pill gray" onClick={() => add([p])}>
                                + Thêm
                              </button>
                            )}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          {picks && <p className="muted small">Điểm thêm vào chưa có giờ, đứng ngay sau điểm gần nó trong ngày. Đổi giờ hoặc xoá trong tab Lịch trình như thường.</p>}
        </div>
      )}
    </div>
  );
}
