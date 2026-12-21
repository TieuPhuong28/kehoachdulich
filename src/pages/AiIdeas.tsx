import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { KIND_INFO, PHOTO_INFO } from '../components/WishList';
import { addWish, dayCount, useStops, useTrip, useWishes } from '../data/repo';
import { AiError, hasAiKey } from '../lib/ai';
import { locate, suggestIdeas, type AiIdea, type IdeaKind } from '../lib/aiTravel';
import { useTripWeather } from '../lib/weather';
import { NotFound } from './TripForm';

const KINDS: IdeaKind[] = ['place', 'checkin', 'food'];
const IDEA_INFO: Record<IdeaKind, { icon: string; label: string }> = { ...KIND_INFO, checkin: PHOTO_INFO };

export default function AiIdeas() {
  const { id } = useParams();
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
  const [kinds, setKinds] = useState<IdeaKind[]>(['place', 'checkin', 'food']);
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [ideas, setIdeas] = useState<AiIdea[]>();
  /** tên → 'adding' | 'added' */
  const [state, setState] = useState<Record<string, 'adding' | 'added'>>({});

  if (trip === undefined || stops === undefined || wishes === undefined) return null;
  if (!trip) return <NotFound />;
  const back = () => navigate(`/trip/${trip.id}?tab=wish`, { replace: true });

  async function run() {
    if (!trip || !stops || !wishes) return;
    setBusy(true);
    setError(undefined);
    try {
      const list = await suggestIdeas({ trip, stops, wishes, weather: weather.days }, { kinds, request });
      const taken = new Set(wishes.map((w) => w.name.trim().toLowerCase()));
      const fresh = list.filter((i) => !taken.has(i.name.trim().toLowerCase()));
      if (!fresh.length) throw new AiError('AI chưa có gợi ý mới. Thử lại hoặc ghi rõ hơn ở "Yêu cầu thêm".');
      setIdeas(fresh);
      setState({});
    } catch (e) {
      setError(e instanceof AiError ? e.message : 'Có lỗi khi hỏi AI. Thử lại nhé.');
    } finally {
      setBusy(false);
    }
  }

  async function add(idea: AiIdea) {
    if (!trip || !stops) return;
    setState((s) => ({ ...s, [idea.name]: 'adding' }));
    // Điểm đến / check-in: tìm vị trí để còn xếp vào lịch trình. Chỉ nhận vị trí tìm thấy trên bản đồ.
    const base = trip.place ?? (stops[0] ? { lat: stops[0].lat, lng: stops[0].lng } : undefined);
    const loc = idea.kind === 'food' ? undefined : await locate(idea.name, idea, base);
    const where = loc?.found ? loc : undefined;
    await addWish(trip.id, {
      kind: idea.kind === 'food' ? 'food' : 'place',
      photo: idea.kind === 'checkin' ? true : undefined,
      name: idea.name.trim(),
      notes: idea.why.trim() || undefined,
      where: idea.kind === 'food' ? idea.where?.trim() || undefined : undefined,
      lat: where?.lat,
      lng: where?.lng,
      address: where?.address,
    });
    setState((s) => ({ ...s, [idea.name]: 'added' }));
  }

  const added = Object.values(state).filter((v) => v === 'added').length;

  return (
    <div className="page">
      <header className="topbar form-bar">
        <button type="button" className="btn ghost" onClick={back}>
          {added ? 'Xong' : 'Huỷ'}
        </button>
        <h1>✨ Gợi ý từ AI</h1>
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
            <span className="label">Muốn gợi ý</span>
            <div className="chips">
              {KINDS.map((k) => {
                const on = kinds.includes(k);
                return (
                  <button
                    key={k}
                    type="button"
                    className={`chip-toggle${on ? ' on' : ''}`}
                    aria-pressed={on}
                    onClick={() => setKinds(on ? kinds.filter((x) => x !== k) : [...kinds, k])}
                  >
                    {IDEA_INFO[k].icon} {IDEA_INFO[k].label}
                  </button>
                );
              })}
            </div>
          </div>
          <label>
            Yêu cầu thêm (không bắt buộc)
            <textarea rows={2} value={request} onChange={(e) => setRequest(e.target.value)} placeholder="Ví dụ: chỗ ít người, hợp trẻ nhỏ, quán ăn bình dân…" />
          </label>
          <button className="btn primary" onClick={run} disabled={busy || !kinds.length}>
            {busy ? 'AI đang nghĩ… (khoảng 10–30 giây)' : ideas ? '↻ Gợi ý khác' : '✨ Gợi ý cho mình'}
          </button>
          {error && <p className="error">{error}</p>}

          {ideas && (
            <ul className="card wishes ideas">
              {ideas.map((i) => {
                const st = state[i.name];
                return (
                  <li key={i.name}>
                    <span className="idea-icon">{IDEA_INFO[i.kind].icon}</span>
                    <span className="wish-text wrap">
                      <b>{i.name}</b>
                      <span className="meta">
                        {i.why}
                        {i.where && ` · ${i.where}`}
                      </span>
                    </span>
                    <button className={`pill${st === 'added' ? '' : ' gray'}`} disabled={!!st} onClick={() => add(i)}>
                      {st === 'added' ? '✓ Đã thêm' : st === 'adding' ? '…' : '+ Thêm'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {ideas && <p className="muted small">AI có thể nhầm: kiểm tra lại trước khi đi. Điểm không tìm thấy trên bản đồ thì thêm vị trí sau bằng link Google Maps.</p>}
        </div>
      )}
    </div>
  );
}
