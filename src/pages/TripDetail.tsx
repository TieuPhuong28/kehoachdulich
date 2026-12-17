import { Fragment, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import MapView, { dayColor } from '../components/MapView';
import AddStopPanel, { type AddMode } from '../components/AddStopPanel';
import MoneyTab from '../components/MoneyTab';
import PrepareTab from '../components/PrepareTab';
import WishList from '../components/WishList';
import WeatherCard, { DayChip } from '../components/WeatherCard';
import ShareSheet from '../components/ShareSheet';
import { kindOf } from '../components/BookingList';
import {
  dateOfDay,
  dayCount,
  dayLabel,
  deleteStop,
  formatDate,
  formatMinutes,
  moneyTotals,
  moveStop,
  moveStopToDay,
  setDayNote,
  setVisited,
  todayISO,
  updateStop,
  useBookings,
  useStops,
  useTrip,
  useExpenses,
  useWishes,
} from '../data/repo';
import { isPending, type Booking, type Expense, type Stop, type Trip, type Wish } from '../data/db';
import { alertText, prepAlerts } from '../lib/prep';
import { directionsUrl, viewUrl } from '../lib/gmaps';
import { shortVND } from '../lib/money';
import { formatKm, useLegs, type Leg } from '../lib/travel';
import { summaryOf, useTripWeather, type TripWeather } from '../lib/weather';
import { NotFound } from './TripForm';

const TABS = [
  { id: 'plan', label: '📅 Lịch trình' },
  { id: 'wish', label: '⭐ Muốn làm' },
  { id: 'prepare', label: '🎒 Chuẩn bị' },
  { id: 'money', label: '💰 Chi phí' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const STAY_OPTIONS = [15, 30, 45, 60, 90, 120, 180, 240, 360];

export default function TripDetail() {
  const { id } = useParams();
  const trip = useTrip(id);
  const [params, setParams] = useSearchParams();
  const tab: Tab = TABS.some((t) => t.id === params.get('tab')) ? (params.get('tab') as Tab) : 'plan';
  const stops = useStops(id);
  const wishes = useWishes(id);
  const expenses = useExpenses(id);
  const bookings = useBookings(id);
  const [sharing, setSharing] = useState(false);

  // Thời tiết từng ngày, theo vị trí trung bình các điểm của ngày đó
  const days = trip ? dayCount(trip.startDate, trip.endDate) : 0;
  const dayPoints = Array.from({ length: days }, (_, i) =>
    (stops ?? []).filter((s) => s.day === i).map((s) => ({ lat: s.lat, lng: s.lng })),
  );
  const weather = useTripWeather(trip && stops ? trip.startDate : undefined, dayPoints, trip?.destination, trip?.place);
  const weatherSummary = summaryOf(weather.days);

  if (trip === undefined || stops === undefined || wishes === undefined || expenses === undefined || bookings === undefined) return null;
  if (!trip) return <NotFound />;
  const ended = trip.endDate < todayISO();
  const todo = trip.startDate > todayISO() && tab !== 'prepare' ? alertText(prepAlerts(trip, bookings)) : '';

  return (
    <div className={`page detail${tab === 'plan' ? ' with-map' : ''}`}>
      <header className="topbar">
        <Link to="/" className="back icon" aria-label="Về danh sách chuyến đi">
          ‹
        </Link>
        <div className="title">
          <h1>{trip.name}</h1>
          <span className="muted small">
            {trip.destination && `${trip.destination} · `}
            {formatDate(trip.startDate)} – {formatDate(trip.endDate)}
          </span>
          {trip.place && (
            <a className="small trip-place" href={viewUrl(trip.place)} target="_blank" rel="noreferrer">
              📍 {trip.place.name}
            </a>
          )}
          {weatherSummary && <span className="muted small trip-weather">🌡️ {weatherSummary}</span>}
        </div>
        <button className="btn small" onClick={() => setSharing(true)}>
          Gửi
        </button>
        <Link to={`/trip/${trip.id}/edit`} className="btn small">
          Sửa
        </Link>
      </header>

      {todo && (
        <button className="todo-banner" onClick={() => setParams({ tab: 'prepare' }, { replace: true })}>
          <span>⚠</span>
          <span className="grow">
            <b>Cần chuẩn bị:</b> {todo}
          </span>
          <span>›</span>
        </button>
      )}

      {ended && (
        <Link to={`/trip/${trip.id}/summary`} className="summary-banner">
          <span>🏆</span>
          <span className="grow">
            <b>Chuyến đi đã kết thúc</b>
            <span className="small">Xem tổng kết: đã đi đâu, đạt thành tựu gì</span>
          </span>
          <span>›</span>
        </Link>
      )}

      <nav className="tabs seg main-tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === tab}
            className={t.id === tab ? 'on' : ''}
            onClick={() => setParams(t.id === 'plan' ? {} : { tab: t.id }, { replace: true })}
          >
            <span className="ti">{t.label.split(' ')[0]}</span>
            <span>{t.label.split(' ').slice(1).join(' ')}</span>
          </button>
        ))}
      </nav>

      {tab === 'plan' && (
        <PlanTab key={trip.id} trip={trip} stops={stops} wishes={wishes} expenses={expenses} bookings={bookings} weather={weather} />
      )}
      {tab === 'wish' && <WishList trip={trip} wishes={wishes} stops={stops} />}
      {tab === 'prepare' && <PrepareTab trip={trip} />}
      {tab === 'money' && <MoneyTab trip={trip} stops={stops} />}
      {sharing && <ShareSheet trip={trip} onClose={() => setSharing(false)} />}
    </div>
  );
}

function PlanTab({
  trip,
  stops,
  wishes,
  expenses,
  bookings,
  weather,
}: {
  trip: Trip;
  stops: Stop[];
  wishes: Wish[];
  expenses: Expense[];
  bookings: Booking[];
  weather: TripWeather;
}) {
  // Đang trong chuyến đi thì mở sẵn ngày hôm nay
  const [day, setDay] = useState(() => {
    const t = todayISO();
    return t >= trip.startDate && t <= trip.endDate ? dayCount(trip.startDate, t) - 1 : 0;
  });
  const [selectedId, setSelectedId] = useState<string>();
  const [adding, setAdding] = useState<AddMode>();
  const [picked, setPicked] = useState<{ lat: number; lng: number }>();

  const days = dayCount(trip.startDate, trip.endDate);
  const today = Math.min(day, days - 1);
  const dayStops = stops.filter((s) => s.day === today);
  const legs = useLegs(dayStops);
  const wishFoods = wishes.filter((w) => w.kind === 'food').map((w) => w.name);
  const started = todayISO() >= trip.startDate;
  const dayEvents = bookingEvents(bookings, dateOfDay(trip.startDate, today));

  const closeAdd = () => {
    setAdding(undefined);
    setPicked(undefined);
  };

  return (
    <>
      <nav className="days">
        {Array.from({ length: days }, (_, i) => (
          <button
            key={i}
            className={i === today ? 'on' : ''}
            style={i === today ? { background: dayColor(i), borderColor: dayColor(i) } : undefined}
            onClick={() => {
              setDay(i);
              setSelectedId(undefined);
              closeAdd();
            }}
          >
            <strong>Ngày {i + 1}</strong>
            <span>{dayLabel(trip.startDate, i)}</span>
            <DayChip weather={weather.days[i]} />
            <DayMoneyChip expenses={expenses.filter((e) => e.day === i)} started={started} />
          </button>
        ))}
      </nav>

      <MapView
        stops={dayStops}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onPick={adding === 'map' ? (lat, lng) => setPicked({ lat, lng }) : undefined}
        picked={picked}
        base={trip.place}
      />

      {adding ? (
        <AddStopPanel
          tripId={trip.id}
          day={today}
          dayText={`ngày ${today + 1}`}
          destination={trip.destination}
          mode={adding}
          setMode={setAdding}
          picked={picked}
          onPreview={setPicked}
          onClose={closeAdd}
          near={trip.place ?? (stops[0] ? { lat: stops[0].lat, lng: stops[0].lng } : undefined)}
        />
      ) : (
        <div className="plan-list">
          <DaySummary stops={dayStops} legs={legs} eventTimes={dayEvents.map((ev) => ev.time)} />
          <WeatherCard weather={weather.days[today]} loading={weather.loading} noPlace={weather.noPlace} />
          <DayNote key={`${trip.id}-${today}`} tripId={trip.id} day={today} text={trip.dayNotes?.[today]} />
          {dayEvents.length > 0 && (
            <ul className="day-events">
              {dayEvents.map((ev) => (
                <li key={ev.key}>
                  <Link to={`/trip/${trip.id}/booking/${ev.booking.id}`}>
                    <span>{ev.icon}</span>
                    <span className="grow">
                      {ev.time && <b>{ev.time} </b>}
                      {ev.text}
                    </span>
                    {isPending(ev.booking) && <span className="chip hot">Chưa đặt</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {dayStops.length === 0 ? (
            <p className="empty muted">Ngày {today + 1} chưa có điểm nào.</p>
          ) : (
            <ol className="stops">
              {dayStops.map((s, i) => (
                <Fragment key={s.id}>
                  {i > 0 && <LegRow leg={legs?.[i - 1]} from={dayStops[i - 1]} to={s} />}
                  <StopRow
                    stop={s}
                    index={i}
                    last={i === dayStops.length - 1}
                    days={days}
                    started={started}
                    wishFoods={wishFoods}
                    expenses={expenses.filter((e) => e.stopId === s.id)}
                    selected={s.id === selectedId}
                    onSelect={() => setSelectedId(s.id === selectedId ? undefined : s.id)}
                  />
                </Fragment>
              ))}
            </ol>
          )}
          <DayMoneyTotal tripId={trip.id} day={today} started={started} expenses={expenses.filter((e) => e.day === today)} />
          <div className="actions">
            <button className="btn primary grow" onClick={() => setAdding('search')}>
              + Thêm điểm
            </button>
            <Link to={`/trip/${trip.id}/ai-plan${dayStops.length ? `?day=${today}` : ''}`} className="btn ai">
              ✨ AI lên lịch
            </Link>
          </div>
          {trip.notes && (
            <details className="notes-box">
              <summary>📝 Ghi chú chuyến đi</summary>
              <p className="notes">{trip.notes}</p>
            </details>
          )}
        </div>
      )}
    </>
  );
}

/** ⚠ Lưu ý trong ngày: bấm để sửa */
function DayNote({ tripId, day, text }: { tripId: string; day: number; text?: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text ?? '');

  async function save(e: FormEvent) {
    e.preventDefault();
    await setDayNote(tripId, day, draft);
    setEditing(false);
  }

  if (editing) {
    return (
      <form className="day-note editing" onSubmit={save}>
        <label>
          ⚠ Lưu ý trong ngày
          <textarea rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus placeholder="Đường đèo, giờ mở cửa, đặt bàn trước…" />
        </label>
        <div className="row wrap">
          <button className="btn small primary" type="submit">
            Lưu
          </button>
          <button className="btn small" type="button" onClick={() => (setDraft(text ?? ''), setEditing(false))}>
            Huỷ
          </button>
        </div>
      </form>
    );
  }
  if (!text) {
    return (
      <button className="add-note" onClick={() => setEditing(true)}>
        + Lưu ý trong ngày
      </button>
    );
  }
  return (
    <button className="day-note" onClick={() => setEditing(true)} aria-label="Sửa lưu ý trong ngày">
      <span>
        ⚠ <b>Lưu ý trong ngày:</b> {text}
      </span>
      <span className="edit-hint">Sửa</span>
    </button>
  );
}

const toMin = (hhmm?: string) => (hhmm && /^\d{1,2}:\d{2}$/.test(hhmm) ? Number(hhmm.slice(0, -3)) * 60 + Number(hhmm.slice(-2)) : undefined);

/** Khoảng trống giữa hai điểm: giờ đến điểm sau trừ (giờ đến + ở lại + đường đi) của điểm trước */
function freeTime(from: Stop, to: Stop, leg?: Leg) {
  const a = toMin(from.time);
  const b = toMin(to.time);
  if (a === undefined || b === undefined || !from.stayMinutes || !leg) return undefined;
  const free = b - (a + from.stayMinutes + leg.minutes);
  if (free < 45) return undefined;
  const start = a + from.stayMinutes + leg.minutes;
  const meal = start <= 13 * 60 && b >= 11 * 60 + 30 ? 'ăn trưa?' : start <= 19 * 60 + 30 && b >= 18 * 60 ? 'ăn tối?' : undefined;
  return { minutes: Math.round(free), meal };
}

function LegRow({ leg, from, to }: { leg?: Leg; from: Stop; to: Stop }) {
  const free = freeTime(from, to, leg);
  return (
    <li className="leg" aria-label="Thời gian di chuyển">
      {!leg ? (
        <span className="muted">🚗 …</span>
      ) : leg.estimated ? (
        <span className="warn" title="Không lấy được đường đi, đây là số ước tính">
          ⚠ ước tính · {formatMinutes(leg.minutes)} · {formatKm(leg.km)}
        </span>
      ) : (
        <span>
          🚗 {formatMinutes(leg.minutes)} · {formatKm(leg.km)}
        </span>
      )}
      {free && (
        <span className="free">
          · trống {formatMinutes(free.minutes)}
          {free.meal && ` – ${free.meal}`}
        </span>
      )}
    </li>
  );
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

function StopRow({
  stop,
  index,
  last,
  days,
  started,
  wishFoods,
  expenses,
  selected,
  onSelect,
}: {
  stop: Stop;
  index: number;
  last: boolean;
  days: number;
  started: boolean;
  wishFoods: string[];
  expenses: Expense[];
  selected: boolean;
  onSelect: () => void;
}) {
  const summary = [stop.time, stop.stayMinutes && `ở ${formatMinutes(stop.stayMinutes)}`].filter(Boolean).join(' · ');

  return (
    <li className={`stop${selected ? ' selected' : ''}${stop.visitedAt ? ' visited' : ''}`}>
      <button className="stop-main" onClick={onSelect} aria-expanded={selected}>
        <span className="num" style={{ background: dayColor(stop.day) }}>
          {stop.visitedAt ? '✓' : index + 1}
        </span>
        <span className="stop-text">
          <strong>
            {stop.name}
            {stop.wishId && (
              <span className="star" title="Có trong Muốn làm">
                ⭐
              </span>
            )}
          </strong>
          {selected && stop.address ? (
            <span className="muted small">{stop.address}</span>
          ) : (
            (summary || stop.visitedAt) && (
              <span className="muted small">
                {stop.visitedAt ? `Đã tới ${clock(stop.visitedAt)}` : summary}
              </span>
            )
          )}
        </span>
      </button>
      <a className="btn small gmaps" href={directionsUrl(stop.lat, stop.lng)} target="_blank" rel="noreferrer">
        Chỉ đường
      </a>
      {!selected && stop.caution && <div className="tagline warn">⚠ {stop.caution}</div>}
      {!selected && !!stop.foods?.length && <div className="tagline food">🍜 Nên ăn: {stop.foods.join(', ')}</div>}
      {!selected && expenses.length > 0 && <MoneyLine expenses={expenses} started={started} onOpen={onSelect} />}

      {selected && (
        <div className="stop-tools">
          <div className="row">
            <label>
              Giờ đến
              <input
                type="time"
                value={stop.time ?? ''}
                onChange={(e) => updateStop(stop.id, { time: e.target.value || undefined })}
              />
            </label>
            <label>
              Ở lại
              <select
                value={stop.stayMinutes ?? ''}
                onChange={(e) => updateStop(stop.id, { stayMinutes: Number(e.target.value) || undefined })}
              >
                <option value="">Chưa đặt</option>
                {STAY_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {formatMinutes(m)}
                  </option>
                ))}
                {!!stop.stayMinutes && !STAY_OPTIONS.includes(stop.stayMinutes) && (
                  <option value={stop.stayMinutes}>{formatMinutes(stop.stayMinutes)}</option>
                )}
              </select>
            </label>
          </div>
          <label>
            ⚠ Lưu ý
            <textarea
              rows={2}
              defaultValue={stop.caution ?? ''}
              placeholder="Đường trơn, giờ mở cửa, vé vào cửa…"
              onBlur={(e) => updateStop(stop.id, { caution: e.target.value.trim() || undefined })}
            />
          </label>
          <FoodPicker stop={stop} wishFoods={wishFoods} />
          <label>
            Ghi chú
            <textarea
              rows={2}
              defaultValue={stop.notes ?? ''}
              onBlur={(e) => updateStop(stop.id, { notes: e.target.value.trim() || undefined })}
            />
          </label>
          {stop.wishId && !stop.visitedAt && (
            <p className="wish-hint small">
              ⭐ Điểm này có trong Muốn làm.{' '}
              {started ? 'Tới nơi thì bấm "Đã tới" để mở thành tựu.' : 'Khi đi, tới nơi bấm "Đã tới" để mở thành tựu.'}
            </p>
          )}
          <StopExpenses expenses={expenses} started={started} />
          <Link className="btn small" to={`/trip/${stop.tripId}/expense/new?mode=${stop.visitedAt ? 'spend' : 'plan'}&day=${stop.day}&stop=${stop.id}`}>
            {expenses.length ? '💰 + Thêm khoản khác ở đây' : '💰 + Chi phí ở đây'}
          </Link>
          <div className="row wrap">
            <button className="btn small" disabled={index === 0} onClick={() => moveStop(stop.id, -1)}>
              ↑ Lên
            </button>
            <button className="btn small" disabled={last} onClick={() => moveStop(stop.id, 1)}>
              ↓ Xuống
            </button>
            {days > 1 && (
              <select
                className="small-select"
                value={stop.day}
                aria-label="Chuyển sang ngày khác"
                onChange={(e) => moveStopToDay(stop.id, Number(e.target.value))}
              >
                {Array.from({ length: days }, (_, d) => (
                  <option key={d} value={d}>
                    {d === stop.day ? `Đang ở ngày ${d + 1}` : `Chuyển sang ngày ${d + 1}`}
                  </option>
                ))}
              </select>
            )}
            <a className="btn small" href={viewUrl(stop)} target="_blank" rel="noreferrer">
              Google Maps
            </a>
            <button
              className="btn small danger"
              onClick={() => confirm(`Xoá "${stop.name}" khỏi lịch trình?`) && deleteStop(stop.id)}
            >
              Xoá
            </button>
          </div>
          {started || stop.visitedAt ? (
            <div className="row">
              <button className="btn" onClick={onSelect}>
                Xong
              </button>
              <button
                className={`btn ${stop.visitedAt ? '' : 'primary'}`}
                onClick={() => setVisited(stop.id, !stop.visitedAt)}
              >
                {stop.visitedAt ? `✓ Đã tới ${clock(stop.visitedAt)} · bỏ` : '✓ Đã tới'}
              </button>
            </div>
          ) : (
            <button className="btn primary" onClick={onSelect}>
              Xong
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/** 🍜 Nên ăn ở đây: chọn từ Muốn làm hoặc gõ món khác */
function FoodPicker({ stop, wishFoods }: { stop: Stop; wishFoods: string[] }) {
  const foods = stop.foods ?? [];
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const set = (list: string[]) => updateStop(stop.id, { foods: list.length ? list : undefined });
  const add = (name: string) => {
    const n = name.trim();
    if (n && !foods.some((f) => f.toLowerCase() === n.toLowerCase())) set([...foods, n]);
  };
  const suggestions = wishFoods.filter((f) => !foods.some((x) => x.toLowerCase() === f.toLowerCase()));

  return (
    <div className="field-group">
      <span className="label">🍜 Nên ăn ở đây / gần đây</span>
      <div className="chips">
        {foods.map((f) => (
          <button key={f} className="chip-food" onClick={() => set(foods.filter((x) => x !== f))} aria-label={`Bỏ ${f}`}>
            {f} ×
          </button>
        ))}
        {suggestions.map((f) => (
          <button key={f} className="chip-add" onClick={() => add(f)}>
            + {f}
          </button>
        ))}
        {!typing && (
          <button className="chip-add" onClick={() => setTyping(true)}>
            + Món khác
          </button>
        )}
      </div>
      {typing && (
        <form
          className="inline"
          onSubmit={(e) => {
            e.preventDefault();
            add(draft);
            setDraft('');
            setTyping(false);
          }}
        >
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Tên món" autoFocus enterKeyHint="done" />
          <button className="btn small primary" type="submit">
            Thêm
          </button>
        </form>
      )}
    </div>
  );
}

/** Link sửa một khoản tiền. Đã vào chuyến thì mở sẵn ô "Đã chi" */
function expenseEditUrl(e: Expense, started: boolean) {
  if (e.bookingId) return `/trip/${e.tripId}/booking/${e.bookingId}`;
  return `/trip/${e.tripId}/expense/${e.id}${started ? '?focus=actual' : ''}`;
}

/**
 * 💰 Tiền ở điểm này: đã chi / dự kiến. Bấm để sửa:
 * một khoản thì mở thẳng khoản đó, nhiều khoản thì mở chi tiết điểm để chọn khoản.
 */
function MoneyLine({ expenses, started, onOpen }: { expenses: Expense[]; started: boolean; onOpen: () => void }) {
  const actual = expenses.reduce((s, e) => s + (e.actual ?? 0), 0);
  const planned = expenses.reduce((s, e) => s + (e.planned ?? 0), 0);
  const paid = expenses.some((e) => e.actual !== undefined);
  const content = (
    <>
      <span className="grow">
        💰 {paid ? `Đã chi ${shortVND(actual)}` : `Dự kiến ${shortVND(planned)}`}
        {paid && planned > 0 && <span className="muted"> · KH {shortVND(planned)}</span>}
        {' · '}
        {expenses.map((e) => e.title).join(', ')}
      </span>
      <span className="edit-hint">Sửa ›</span>
    </>
  );
  if (expenses.length === 1) {
    return (
      <Link className="tagline money" to={expenseEditUrl(expenses[0], started)} aria-label={`Sửa ${expenses[0].title}`}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" className="tagline money" onClick={onOpen} aria-label="Xem các khoản tiền ở điểm này">
      {content}
    </button>
  );
}

/** Các khoản tiền đã có ở điểm này, trong phần chi tiết: bấm để sửa từng khoản */
function StopExpenses({ expenses, started }: { expenses: Expense[]; started: boolean }) {
  if (!expenses.length) return null;
  return (
    <div className="field-group">
      <span className="label">💰 Chi phí ở đây · bấm để sửa{started ? ', nhập số tiền thật' : ''}</span>
      <ul className="stop-expenses">
        {expenses.map((e) => (
          <li key={e.id}>
            <Link to={expenseEditUrl(e, started)}>
              <span className="grow">{e.title}</span>
              {e.actual !== undefined ? (
                <span>
                  <b className={e.planned !== undefined && e.actual > e.planned ? 'over' : ''}>{shortVND(e.actual)}</b>
                  {e.planned !== undefined && <span className="muted"> / KH {shortVND(e.planned)}</span>}
                </span>
              ) : (
                <span className="muted">Dự kiến {shortVND(e.planned ?? 0)}</span>
              )}
              <span>›</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 💰 Tiền của một ngày trên nút chọn ngày.
 * Trước chuyến đi: dự kiến (≈). Khi đã đi: đã chi, chưa chi gì thì vẫn hiện dự kiến.
 */
function DayMoneyChip({ expenses, started }: { expenses: Expense[]; started: boolean }) {
  const { planned, actual } = moneyTotals(expenses);
  if (!planned && !actual) return null;
  const showActual = started ? actual > 0 : !planned;
  return (
    <span className="day-money" title={showActual ? 'Đã chi' : 'Dự kiến'}>
      {showActual ? `💰 ${shortVND(actual)}` : `≈ ${shortVND(planned)}`}
    </span>
  );
}

/** Tóm tắt ngày: số điểm, từ mấy giờ tới mấy giờ, tổng thời gian đi đường */
function DaySummary({ stops, legs, eventTimes }: { stops: Stop[]; legs?: Leg[]; eventTimes: (string | undefined)[] }) {
  if (!stops.length) return null;
  const starts = [...stops.map((s) => toMin(s.time)), ...eventTimes.map(toMin)].filter((m): m is number => m !== undefined);
  const ends = stops
    .map((s) => {
      const t = toMin(s.time);
      return t === undefined ? undefined : t + (s.stayMinutes ?? 0);
    })
    .filter((m): m is number => m !== undefined);
  const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const from = starts.length ? Math.min(...starts) : undefined;
  const to = ends.length ? Math.max(...ends) : undefined;
  const drive = legs?.length ? legs.reduce((s, l) => s + l.minutes, 0) : 0;
  const parts = [
    `${stops.length} điểm`,
    from !== undefined && to !== undefined && to > from && `${hhmm(from)} – ${hhmm(to)}`,
    drive > 0 && `🚗 ${formatMinutes(drive)} đi đường${legs!.some((l) => l.estimated) ? ' (ước tính)' : ''}`,
  ].filter(Boolean);
  return <p className="day-summary">{parts.join(' · ')}</p>;
}

/** 💰 Tổng tiền cuối ngày, bấm để sang tab Chi phí */
function DayMoneyTotal({ tripId, day, started, expenses }: { tripId: string; day: number; started: boolean; expenses: Expense[] }) {
  const { planned, actual } = moneyTotals(expenses);
  if (!planned && !actual) {
    return (
      <Link className="day-total empty-total" to={`/trip/${tripId}/expense/new?mode=${started ? 'spend' : 'plan'}&day=${day}`}>
        <span>💰</span>
        <span className="grow">Ngày {day + 1} chưa có chi phí</span>
        <span className="small">+ Thêm</span>
      </Link>
    );
  }
  const over = planned > 0 && actual > planned;
  return (
    <Link className="day-total" to={`/trip/${tripId}?tab=money`}>
      <span>💰</span>
      <span className="grow">
        <b>Tổng ngày {day + 1}:</b>{' '}
        {actual ? (
          <>
            đã chi <b className={over ? 'over' : ''}>{shortVND(actual)}</b>
            {planned > 0 && <span className="muted"> / dự kiến {shortVND(planned)}</span>}
          </>
        ) : (
          <>
            dự kiến <b>{shortVND(planned)}</b>
          </>
        )}
      </span>
      <span>›</span>
    </Link>
  );
}

/** Xe, tàu, máy bay, nhận/trả phòng rơi vào một ngày: hiện trong lịch trình ngày đó */
function bookingEvents(bookings: Booking[], date: string) {
  const out: { key: string; time?: string; icon: string; text: string; booking: Booking }[] = [];
  for (const b of bookings) {
    const d = b.datetime?.slice(0, 10);
    const time = b.datetime?.slice(11, 16) || undefined;
    if (b.kind === 'hotel') {
      if (d === date) out.push({ key: b.id + 'in', time, icon: '🏨', text: `Nhận phòng · ${b.title}`, booking: b });
      if (b.endDate === date && d !== date) out.push({ key: b.id + 'out', icon: '🏨', text: `Trả phòng · ${b.title}`, booking: b });
    } else if (d === date) {
      out.push({ key: b.id, time, icon: kindOf(b.kind).icon, text: b.title, booking: b });
    }
  }
  return out.sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
}
