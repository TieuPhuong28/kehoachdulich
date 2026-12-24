import { Fragment, useEffect, useState, type FormEvent } from 'react';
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
  setStays,
  setVisited,
  todayISO,
  updateStop,
  useBookings,
  useStops,
  useTrip,
  useExpenses,
  usePacking,
  useWishes,
} from '../data/repo';
import { isPending, type Booking, type Expense, type Stop, type Trip, type TripPlace, type Wish } from '../data/db';

import { alertText, prepAlerts } from '../lib/prep';
import { directionsUrl, viewUrl } from '../lib/gmaps';
import { perPersonText, shortVND } from '../lib/money';
import { formatKm, useLegs, type Leg } from '../lib/travel';
import { useScrollLock } from '../lib/useScrollLock';
import { STOP_KINDS, kindOfStop, stopIcon } from '../lib/stopKinds';
import { iconOf, range, summaryOf, useTripWeather, warningsOf, type DayWeather, type TripWeather } from '../lib/weather';
import { NotFound } from './TripForm';
import { DayTodos, StopTodos, WishAttachSheet } from '../components/WishTodos';
import { setMapHidden, useMapHidden } from '../lib/mapPref';
import { allStays, basesOfDay, dayBases, nearOfDay, nightCount, ownStay, stayOf } from '../lib/stays';
import PlaceField from '../components/PlaceField';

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
  const mapHidden = useMapHidden();
  const stops = useStops(id);
  const wishes = useWishes(id);
  const expenses = useExpenses(id);
  const bookings = useBookings(id);
  const packing = usePacking(id);
  const [sharing, setSharing] = useState(false);

  // Thời tiết từng ngày, theo vị trí trung bình các điểm của ngày đó
  const days = trip ? dayCount(trip.startDate, trip.endDate) : 0;
  const dayPoints = Array.from({ length: days }, (_, i) => {
    const list = (stops ?? []).filter((s) => s.day === i).map((s) => ({ lat: s.lat, lng: s.lng }));
    // Ngày chưa có điểm: thời tiết ở nơi ở của ngày đó
    const home = trip ? (stayOf(trip, i, days) ?? stayOf(trip, i - 1, days)) : undefined;
    return list.length || !home ? list : [{ lat: home.lat, lng: home.lng }];
  });
  const weather = useTripWeather(trip && stops ? trip.startDate : undefined, dayPoints, trip?.destination, trip?.place);
  const weatherSummary = summaryOf(weather.days);

  if (trip === undefined || stops === undefined || wishes === undefined || expenses === undefined || bookings === undefined) return null;
  if (!trip) return <NotFound />;
  const ended = trip.endDate < todayISO();

  return (
    <div className={`page detail${tab === 'plan' && !mapHidden ? ' with-map' : ''}`}>
      <header className="topbar">
        <Link to="/" className="back icon" aria-label="Về danh sách chuyến đi">
          ‹
        </Link>
        <div className="title">
          <h1>{trip.name}</h1>
          <span className="muted small">
            {trip.destination && `${trip.destination} · `}
            {dateRange(trip.startDate, trip.endDate)}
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

      {!ended && tab !== 'prepare' && packing && (
        <TripProgress
          trip={trip}
          stops={stops}
          expenses={expenses}
          bookings={bookings}
          packed={packing.filter((p) => p.packed).length}
          packTotal={packing.length}
          onPrepare={() => setParams({ tab: 'prepare' }, { replace: true })}
          onMoney={() => setParams({ tab: 'money' }, { replace: true })}
        />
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

/** "01/01 – 03/01/2027"; khác năm thì ghi đủ cả hai */
function dateRange(start: string, end: string) {
  return start.slice(0, 4) === end.slice(0, 4) ? `${formatDate(start).slice(0, 5)} – ${formatDate(end)}` : `${formatDate(start)} – ${formatDate(end)}`;
}

/**
 * Tiến độ chuyến ở đầu trang.
 * Trước chuyến: còn mấy ngày + chuẩn bị bao nhiêu phần, việc còn thiếu (bấm sang tab Chuẩn bị).
 * Đang đi: ngày mấy / tổng, bao nhiêu điểm đã tới, đã chi / dự kiến.
 */
function TripProgress({
  trip,
  stops,
  expenses,
  bookings,
  packed,
  packTotal,
  onPrepare,
  onMoney,
}: {
  trip: Trip;
  stops: Stop[];
  expenses: Expense[];
  bookings: Booking[];
  packed: number;
  packTotal: number;
  onPrepare: () => void;
  onMoney: () => void;
}) {
  const today = todayISO();
  if (trip.startDate > today) {
    const daysLeft = dayCount(today, trip.startDate) - 1;
    const booked = bookings.filter((b) => !isPending(b)).length;
    const total = bookings.length + packTotal;
    const done = booked + packed;
    const todo = alertText(prepAlerts(trip, bookings));
    return (
      <button className="trip-progress" onClick={onPrepare}>
        <span className="tp-line">
          <b>{daysLeft <= 1 ? 'Ngày mai đi' : `Còn ${daysLeft} ngày`}</b>
          <span className="muted">· Chuẩn bị {total ? `${done}/${total}` : 'chưa có gì'}</span>
          <span className="tp-chev">›</span>
        </span>
        {total > 0 && <ProgressBar value={done / total} />}
        {todo ? <span className="tp-todo">⚠ Còn: {todo}</span> : total > 0 && done === total && <span className="tp-ok">✓ Đã chuẩn bị xong</span>}
      </button>
    );
  }
  const days = dayCount(trip.startDate, trip.endDate);
  const dayNo = dayCount(trip.startDate, today);
  const visited = stops.filter((s) => s.visitedAt).length;
  const { planned, actual } = moneyTotals(expenses);
  const target = trip.budget || planned;
  const over = target > 0 && actual > target;
  const each = perPersonText(actual, trip.people);
  return (
    <div className="trip-progress">
      <span className="tp-line">
        <b>
          Ngày {dayNo}/{days}
        </b>
        {stops.length > 0 && (
          <span className="muted">
            · {visited}/{stops.length} điểm đã tới
          </span>
        )}
      </span>
      {stops.length > 0 && <ProgressBar value={visited / stops.length} />}
      {(target > 0 || actual > 0) && (
        <button className={`tp-money${over ? ' over' : ''}`} onClick={onMoney}>
          💰 Đã chi {shortVND(actual)}
          {target > 0 && ` / ${trip.budget ? 'ngân sách ' : ''}${shortVND(target)}`}
          {over && ` · vượt ${shortVND(actual - target)}`}
          {each && ` · ${each}`} ›
        </button>
      )}
    </div>
  );
}

function ProgressBar({ value }: { value: number }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <span className="tp-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${pct}%` }} />
    </span>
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
  const mapHidden = useMapHidden();

  const days = dayCount(trip.startDate, trip.endDate);
  // day = -1: xem cả chuyến
  const all = day < 0 && days > 1;
  const today = all ? 0 : Math.min(Math.max(day, 0), days - 1);
  const dayStops = all ? [] : stops.filter((s) => s.day === today);
  // Đường đi trong ngày: tính cả đoạn từ nơi ở đi và về nơi ở
  const { start: home0, end: home1 } = all ? {} : dayBases(trip, today, days);
  const fromHome = dayStops.length ? home0 : undefined;
  const toHome = dayStops.length ? home1 : undefined;
  const allLegs = useLegs([...(fromHome ? [fromHome] : []), ...dayStops, ...(toHome ? [toHome] : [])]);
  const off = fromHome ? 1 : 0;
  const legs = allLegs?.slice(off, off + Math.max(0, dayStops.length - 1));
  const homeLegs = { from: fromHome && allLegs?.[0], to: toHome && allLegs?.[allLegs.length - 1] };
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
        {days > 1 && (
          <button
            className={`all-days${all ? ' on' : ''}`}
            onClick={() => {
              setDay(-1);
              setSelectedId(undefined);
              closeAdd();
            }}
          >
            <strong>Cả chuyến</strong>
            <span>{days} ngày</span>
            <span className="day-weather">{stops.length} điểm</span>
          </button>
        )}
        {Array.from({ length: days }, (_, i) => (
          <button
            key={i}
            className={`${!all && i === today ? 'on' : ''}${dateOfDay(trip.startDate, i) === todayISO() ? ' is-today' : ''}`}
            aria-current={dateOfDay(trip.startDate, i) === todayISO() ? 'date' : undefined}
            style={!all && i === today ? { background: dayColor(i), borderColor: dayColor(i) } : undefined}
            onClick={() => {
              setDay(i);
              setSelectedId(undefined);
              closeAdd();
            }}
          >
            <strong>
              Ngày {i + 1}
              {dateOfDay(trip.startDate, i) === todayISO() && <span className="today-dot" aria-hidden />}
            </strong>
            <span>{dateOfDay(trip.startDate, i) === todayISO() ? 'Hôm nay' : dayLabel(trip.startDate, i)}</span>
            <DayChip weather={weather.days[i]} />
            <DayMoneyChip expenses={expenses.filter((e) => e.day === i)} started={started} />
          </button>
        ))}
      </nav>

      {/* Ẩn bản đồ: chừa nút hiện lại; chọn điểm bằng "Chạm" thì vẫn cần bản đồ */}
      {mapHidden && adding !== 'map' ? (
        <button className="map-show" onClick={() => setMapHidden(false)}>
          🗺️ Hiện bản đồ
        </button>
      ) : (
        <MapView
          stops={all ? stops : dayStops}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onPick={adding === 'map' ? (lat, lng) => setPicked({ lat, lng }) : undefined}
          picked={picked}
          bases={all ? allStays(trip, days) : basesOfDay(trip, today, days).length ? basesOfDay(trip, today, days) : trip.place ? [trip.place] : []}
          onHide={() => setMapHidden(true)}
        />
      )}

      {all ? (
        <AllDays
          trip={trip}
          stops={stops}
          expenses={expenses}
          started={started}
          weather={weather}
          onOpen={(d, stopId) => {
            setDay(d);
            setSelectedId(stopId);
          }}
        />
      ) : adding ? (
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
          near={nearOfDay(trip, today, days) ?? (stops[0] ? { lat: stops[0].lat, lng: stops[0].lng } : undefined)}
          isToday={dateOfDay(trip.startDate, today) === todayISO()}
        />
      ) : (
        <div className="plan-list">
          <DayHeader
            tripId={trip.id}
            day={today}
            stops={dayStops}
            legs={legs}
            homeLegs={[homeLegs.from, homeLegs.to].filter((l): l is Leg => !!l)}
            eventTimes={dayEvents.map((ev) => ev.time)}
            expenses={expenses.filter((e) => e.day === today)}
            started={started}
            weather={weather.days[today]}
            weatherLoading={weather.loading}
            noPlace={weather.noPlace}
          />
          <DayNote key={`${trip.id}-${today}`} tripId={trip.id} day={today} text={trip.dayNotes?.[today]} />
          <DayStays key={`stay-${trip.id}-${today}`} trip={trip} day={today} days={days} />
          <DayTodos trip={trip} day={today} wishes={wishes} stops={stops} />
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
              {fromHome && <HomeLeg icon="🏠" text={`Từ ${fromHome.name}`} leg={homeLegs.from} />}
              {dayStops.map((s, i) => (
                <Fragment key={s.id}>
                  {i > 0 && <LegRow leg={legs?.[i - 1]} from={dayStops[i - 1]} to={s} />}
                  <StopRow
                    trip={trip}
                    allStops={stops}
                    wishes={wishes}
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
              {toHome && <HomeLeg icon="🛏️" text={`Về ${toHome.name}`} leg={homeLegs.to} />}
            </ol>
          )}
          <div className="actions">
            <button className="btn add-stop grow" onClick={() => setAdding('search')}>
              + Thêm điểm cho ngày {today + 1}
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

/** Cả chuyến: mỗi ngày một khối, bấm ngày hoặc điểm để mở ngày đó */
function AllDays({
  trip,
  stops,
  expenses,
  started,
  weather,
  onOpen,
}: {
  trip: Trip;
  stops: Stop[];
  expenses: Expense[];
  started: boolean;
  weather: TripWeather;
  onOpen: (day: number, stopId?: string) => void;
}) {
  const days = dayCount(trip.startDate, trip.endDate);
  const { planned, actual } = moneyTotals(expenses);
  const visited = stops.filter((s) => s.visitedAt).length;
  return (
    <div className="plan-list all-days-list">
      <p className="day-head-line">
        {[
          `${days} ngày · ${stops.length} điểm`,
          started && stops.length > 0 && `${visited} đã tới`,
          (planned || actual) && `💰 ${started && actual ? `đã chi ${shortVND(actual)}` : `dự kiến ${shortVND(planned)}`}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {Array.from({ length: days }, (_, d) => {
        const list = stops.filter((s) => s.day === d);
        const w = weather.days[d];
        const isToday = dateOfDay(trip.startDate, d) === todayISO();
        return (
          <section key={d} className="ad-day">
            <button className="ad-head" onClick={() => onOpen(d)}>
              <span className="ad-dot" style={{ background: dayColor(d) }} />
              <b>Ngày {d + 1}</b>
              <span className="muted small grow">
                {isToday ? 'Hôm nay' : dayLabel(trip.startDate, d)}
                {w && ` · ${iconOf(w)} ${range(w)}`}
              </span>
              <DayMoneyChip expenses={expenses.filter((e) => e.day === d)} started={started} />
              <span className="muted">›</span>
            </button>
            {list.length === 0 ? (
              <p className="muted small ad-empty">Chưa có điểm nào</p>
            ) : (
              <ol className="ad-stops">
                {list.map((s, i) => (
                  <li key={s.id}>
                    <button onClick={() => onOpen(d, s.id)} className={s.visitedAt ? 'visited' : ''}>
                      <span className="tl-time">{s.time ?? '--:--'}</span>
                      <span className="num" style={{ background: dayColor(d) }}>
                        {s.visitedAt ? '✓' : i + 1}
                      </span>
                      <span className="grow ad-name">
                        {stopIcon(s)} {s.name}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </div>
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

/** Trễ dưới mức này thì bỏ qua (đường đi là ước tính) */
const LATE_TOLERANCE = 10;

/**
 * Giờ không khớp giữa hai điểm liền nhau:
 * điểm sau đặt giờ sớm hơn / trùng điểm trước, hoặc không kịp tới (giờ đến + ở lại + đường đi > giờ điểm sau).
 */
function timeIssue(from: Stop, to: Stop, leg?: Leg): string | undefined {
  const a = toMin(from.time);
  const b = toMin(to.time);
  if (a === undefined || b === undefined) return undefined;
  if (b < a) return `giờ sớm hơn điểm trước (${from.time})`;
  if (b === a) return `trùng giờ với điểm trước (${from.time})`;
  if (!leg) return undefined;
  const late = a + (from.stayMinutes ?? 0) + leg.minutes - b;
  if (late < LATE_TOLERANCE) return undefined;
  return `không kịp, trễ ~${formatMinutes(Math.round(late))}`;
}

/** Đoạn đường từ nơi ở tới điểm đầu, hoặc từ điểm cuối về nơi ở */
function HomeLeg({ icon, text, leg }: { icon: string; text: string; leg?: Leg }) {
  return (
    <li className="leg home-leg" aria-label={text}>
      <span>
        {icon} {text}
        {leg && leg.km >= 0.05 && ` · ${leg.estimated ? '⚠ ước tính ' : '🚗 '}${formatMinutes(leg.minutes)} · ${formatKm(leg.km)}`}
      </span>
    </li>
  );
}

/** 🛏️ Nơi ở: sáng đi từ đâu, tối ngủ ở đâu. Đổi được nơi ở từng đêm. */
function DayStays({ trip, day, days }: { trip: Trip; day: number; days: number }) {
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<TripPlace>();
  const nights = nightCount(days);
  const { start, end } = dayBases(trip, day, days);
  if (nights === 0) return null;
  const hasNight = day < nights;
  const same = start && end && start.lat === end.lat && start.lng === end.lng;
  // Các đêm sau đang dùng chung chỗ mặc định: đổi một lần cho cả mấy đêm liền
  const later: number[] = [];
  for (let n = day + 1; n < nights && !ownStay(trip, n); n++) later.push(n);

  function close() {
    setEditing(false);
    setPicked(undefined);
  }
  async function save(nightsToSet: number[], place: TripPlace | null) {
    await setStays(trip.id, nightsToSet, place);
    close();
  }

  return (
    <div className="day-stays">
      {start && !same && (
        <p className="stay-row">
          <span aria-hidden>🏠</span>
          <span className="grow">
            Sáng đi từ <b>{start.name}</b>
          </span>
        </p>
      )}
      {hasNight && !editing && (
        <p className="stay-row">
          <span aria-hidden>🛏️</span>
          <span className="grow">
            {end ? (
              <>
                Tối ngủ ở <b>{end.name}</b>
                {!ownStay(trip, day) && <span className="muted small"> · điểm đến chính</span>}
              </>
            ) : (
              <span className="muted">Tối ngủ ở đâu? Chọn để bản đồ và AI tính đường đúng hơn.</span>
            )}
          </span>
          <button type="button" className="btn small" onClick={() => setEditing(true)}>
            {end ? 'Đổi' : '+ Chọn'}
          </button>
        </p>
      )}
      {hasNight && editing && (
        <div className="stay-edit">
          {!picked ? (
            <PlaceField
              label={`🛏️ Tối ngày ${day + 1} ngủ ở (homestay, khách sạn…)`}
              near={end ?? start ?? trip.place}
              autoFocus
              onChange={(p) => p && setPicked(p)}
            />
          ) : (
            <p>
              🛏️ <b>{picked.name}</b>
              {picked.address && <span className="muted small block">{picked.address}</span>}
            </p>
          )}
          <div className="row wrap">
            {picked && (
              <button type="button" className="btn small primary" onClick={() => save([day], picked)}>
                Lưu cho tối ngày {day + 1}
              </button>
            )}
            {picked && later.length > 0 && (
              <button type="button" className="btn small" onClick={() => save([day, ...later], picked)}>
                Cả {later.length + 1} đêm (tới tối ngày {later[later.length - 1] + 1})
              </button>
            )}
            {!picked && ownStay(trip, day) && trip.place && (
              <button type="button" className="btn small" onClick={() => save([day], null)}>
                Dùng điểm đến chính
              </button>
            )}
            <button type="button" className="btn small" onClick={close}>
              Huỷ
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function LegRow({ leg, from, to }: { leg?: Leg; from: Stop; to: Stop }) {
  const free = freeTime(from, to, leg);
  const issue = timeIssue(from, to, leg);
  return (
    <li className={`leg${issue ? ' has-issue' : ''}`} aria-label="Thời gian di chuyển">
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
      {issue && <span className="time-issue">⏰ {to.name}: {issue}</span>}
    </li>
  );
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

function StopRow({
  trip,
  allStops,
  wishes,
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
  trip: Trip;
  allStops: Stop[];
  wishes: Wish[];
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
  // Giờ đã nằm ở cột bên trái, dòng phụ chỉ còn thời gian ở lại
  const summary = stop.stayMinutes ? `ở ${formatMinutes(stop.stayMinutes)}` : '';
  const [editing, setEditing] = useState(false);
  const [attaching, setAttaching] = useState(false);

  return (
    <li className={`stop${selected ? ' selected' : ''}${stop.visitedAt ? ' visited' : ''}`}>
      <button className="stop-main" onClick={onSelect} aria-expanded={selected}>
        <span className={`tl-time${stop.time ? '' : ' none'}`}>{stop.time ?? '--:--'}</span>
        <span className="num" style={{ background: dayColor(stop.day) }}>
          {stop.visitedAt ? '✓' : index + 1}
        </span>
        <span className="stop-text">
          <strong>
            <span className="kind-ic" aria-hidden>
              {stopIcon(stop)}
            </span>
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
              <span className="stop-sub">
                {stop.visitedAt && <span className="chip-done">✓ Đã tới {clock(stop.visitedAt)}</span>}
                {summary && <span className="muted small">{summary}</span>}
              </span>
            )
          )}
        </span>
      </button>
      <a className="btn small gmaps" href={directionsUrl(stop.lat, stop.lng)} target="_blank" rel="noreferrer">
        Chỉ đường
      </a>
      {stop.caution && <div className="tagline warn">⚠ {stop.caution}</div>}
      <StopTodos trip={trip} stop={stop} wishes={wishes} />
      {!selected && expenses.length > 0 && <MoneyLine expenses={expenses} started={started} onOpen={onSelect} />}

      {/* Bấm vào điểm: chỉ hiện việc hay dùng khi đi; sửa chi tiết nằm trong bảng ⋯ Sửa */}
      {selected && (
        <div className="stop-quick">
          {stop.notes && <p className="stop-notes small">📝 {stop.notes}</p>}
          {stop.wishId && !stop.visitedAt && (
            <p className="wish-hint small">
              ⭐ Điểm này có trong Muốn làm.{' '}
              {started ? 'Tới nơi thì bấm "Đã tới" để mở thành tựu.' : 'Khi đi, tới nơi bấm "Đã tới" để mở thành tựu.'}
            </p>
          )}
          <StopExpenses expenses={expenses} started={started} />
          <div className="quick-actions">
            {(started || stop.visitedAt) && (
              <button
                className={`btn ${stop.visitedAt ? '' : 'primary'}`}
                onClick={() => setVisited(stop.id, !stop.visitedAt)}
              >
                {stop.visitedAt ? `✓ Đã tới ${clock(stop.visitedAt)} · bỏ` : '✓ Đã tới'}
              </button>
            )}
            <Link className="btn" to={`/trip/${stop.tripId}/expense/new?mode=${stop.visitedAt ? 'spend' : 'plan'}&day=${stop.day}&stop=${stop.id}`}>
              {expenses.length ? '💰 + Khoản khác' : '💰 + Chi phí'}
            </Link>
            <button className="btn" onClick={() => setAttaching(true)}>
              ⭐ + Muốn làm
            </button>
            <button className="btn" onClick={() => setEditing(true)}>
              ⋯ Sửa
            </button>
          </div>
        </div>
      )}
      {attaching && (
        <WishAttachSheet
          trip={trip}
          wishes={wishes}
          stops={allStops}
          target={{ stopId: stop.id }}
          title={`Muốn làm ở ${stop.name}`}
          onClose={() => setAttaching(false)}
        />
      )}
      {editing && (
        <StopEditSheet
          stop={stop}
          index={index}
          last={last}
          days={days}
          wishFoods={wishFoods}
          onClose={() => setEditing(false)}
        />
      )}
    </li>
  );
}

/** Bảng ⋯ Sửa của một điểm: giờ, ở lại, lưu ý, món ăn, ghi chú, đổi thứ tự / ngày, xoá */
function StopEditSheet({
  stop,
  index,
  last,
  days,
  wishFoods,
  onClose,
}: {
  stop: Stop;
  index: number;
  last: boolean;
  days: number;
  wishFoods: string[];
  onClose: () => void;
}) {
  // Esc để đóng (bàn phím, iPad có bàn phím)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  useScrollLock();

  // Bảng có ô nhập nên không đóng khi chạm nhầm ra nền tối: đóng bằng nút "Xong" hoặc phím Esc
  return (
    <div className="sheet-backdrop">
      <div className="bottom-sheet stop-sheet" role="dialog" aria-label={`Sửa ${stop.name}`}>
        <div className="grabber" />
        <div className="sheet-title">
          <b>{stop.name}</b>
          <button className="btn small primary" onClick={onClose}>
            Xong
          </button>
        </div>
        <div className="row">
          <label>
            Giờ đến
            <input type="time" value={stop.time ?? ''} onChange={(e) => updateStop(stop.id, { time: e.target.value || undefined })} />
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
        <KindPicker stop={stop} />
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
        <div className="field-group">
          <span className="label">Thứ tự và ngày</span>
          <div className="row wrap">
            {stop.time ? (
              <span className="muted small">Lịch trình xếp theo giờ: đổi giờ để đổi chỗ.</span>
            ) : (
              <>
                <button className="btn small" disabled={index === 0} onClick={() => moveStop(stop.id, -1)}>
                  ↑ Lên
                </button>
                <button className="btn small" disabled={last} onClick={() => moveStop(stop.id, 1)}>
                  ↓ Xuống
                </button>
              </>
            )}
            {days > 1 && (
              <select
                className="small-select"
                value={stop.day}
                aria-label="Chuyển sang ngày khác"
                onChange={(e) => {
                  moveStopToDay(stop.id, Number(e.target.value));
                  onClose();
                }}
              >
                {Array.from({ length: days }, (_, d) => (
                  <option key={d} value={d}>
                    {d === stop.day ? `Đang ở ngày ${d + 1}` : `Chuyển sang ngày ${d + 1}`}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        <div className="row wrap">
          <a className="btn small" href={viewUrl(stop)} target="_blank" rel="noreferrer">
            Xem trên Google Maps
          </a>
          <button
            className="btn small danger"
            onClick={() => {
              if (confirm(`Xoá "${stop.name}" khỏi lịch trình?`)) {
                onClose();
                deleteStop(stop.id);
              }
            }}
          >
            Xoá điểm này
          </button>
        </div>
      </div>
    </div>
  );
}

/** Loại điểm: chọn một; chưa chọn thì app đoán theo tên (có ghi "app đoán") */
function KindPicker({ stop }: { stop: Stop }) {
  const current = kindOfStop(stop);
  return (
    <div className="field-group">
      <span className="label">
        Loại điểm{!stop.kind && current !== 'other' && <span className="muted"> · app đoán theo tên</span>}
      </span>
      <div className="kind-chips">
        {STOP_KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            className={`kind-chip${k.id === current ? ' on' : ''}${k.id === current && !stop.kind ? ' guessed' : ''}`}
            aria-pressed={k.id === current}
            onClick={() => updateStop(stop.id, { kind: k.id })}
          >
            {k.icon} {k.label}
          </button>
        ))}
      </div>
    </div>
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

/**
 * Ô đầu ngày: khung giờ, đi đường, và 3 ô số liệu (điểm · tiền · thời tiết).
 * Thời tiết chỉ một ô nhỏ, bấm để mở thẻ đầy đủ; lưu ý thời tiết luôn hiện một dòng.
 */
function DayHeader({
  tripId,
  day,
  stops,
  legs,
  homeLegs = [],
  eventTimes,
  expenses,
  started,
  weather,
  weatherLoading,
  noPlace,
}: {
  tripId: string;
  day: number;
  stops: Stop[];
  legs?: Leg[];
  /** Đoạn từ nơi ở đi và về nơi ở */
  homeLegs?: Leg[];
  eventTimes: (string | undefined)[];
  expenses: Expense[];
  started: boolean;
  weather?: DayWeather;
  weatherLoading: boolean;
  noPlace: boolean;
}) {
  const [showWeather, setShowWeather] = useState(false);

  // Khung giờ: từ giờ sớm nhất (kể cả xe, nhận phòng) tới lúc rời điểm cuối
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
  const driveLegs = [...(legs ?? []), ...homeLegs];
  const drive = driveLegs.reduce((sum, l) => sum + l.minutes, 0);
  const line = [
    from !== undefined && to !== undefined && to > from && `🕘 ${hhmm(from)} – ${hhmm(to)}`,
    drive > 0 && `🚗 ${formatMinutes(drive)} đi đường${driveLegs.some((l) => l.estimated) ? ' (ước tính)' : ''}`,
  ].filter(Boolean);

  const visited = stops.filter((s) => s.visitedAt).length;
  const { planned, actual } = moneyTotals(expenses);
  const showActual = started ? actual > 0 : !planned && actual > 0;
  const over = planned > 0 && actual > planned;
  const warnings = weather ? warningsOf(weather) : [];
  const timeIssues = stops.slice(1).filter((s, i) => timeIssue(stops[i], s, legs?.[i])).length;

  return (
    <section className="day-head" aria-label={`Tóm tắt ngày ${day + 1}`}>
      {line.length > 0 && <p className="day-head-line">{line.join(' · ')}</p>}
      <div className="day-stats">
        <div className="stat">
          <b>{stops.length}</b>
          <span>{started && stops.length ? `điểm · ${visited} đã tới` : 'điểm'}</span>
        </div>
        <Link
          className="stat"
          to={planned || actual ? `/trip/${tripId}?tab=money` : `/trip/${tripId}/expense/new?mode=${started ? 'spend' : 'plan'}&day=${day}`}
        >
          {planned || actual ? (
            <>
              <b className={over ? 'over' : ''}>{shortVND(showActual ? actual : planned)}</b>
              <span>{showActual ? (planned ? `đã chi / KH ${shortVND(planned)}` : 'đã chi') : 'dự kiến'}</span>
            </>
          ) : (
            <>
              <b className="add">+ 💰</b>
              <span>chưa có chi phí</span>
            </>
          )}
        </Link>
        <button
          type="button"
          className={`stat${showWeather ? ' on' : ''}`}
          onClick={() => setShowWeather((v) => !v)}
          aria-expanded={showWeather}
          disabled={!weather}
        >
          {weather ? (
            <>
              <b>
                {iconOf(weather)} {weather.mode === 'climate' && '~'}
                {range(weather)}
              </b>
              <span>{weather.rainPct !== undefined ? `mưa ${weather.rainPct}%` : 'thời tiết'} {showWeather ? '▴' : '▾'}</span>
            </>
          ) : (
            <>
              <b>{weatherLoading ? '…' : '—'}</b>
              <span>{weatherLoading ? 'thời tiết' : noPlace ? 'chưa có vị trí' : 'chưa có'}</span>
            </>
          )}
        </button>
      </div>
      {!showWeather && warnings.length > 0 && (
        <button type="button" className="day-head-warn" onClick={() => setShowWeather(true)}>
          ⚠ {warnings[0]}
          {warnings.length > 1 && ` (+${warnings.length - 1})`}
        </button>
      )}
      {showWeather && <WeatherCard weather={weather} loading={weatherLoading} noPlace={noPlace} />}
      {timeIssues > 0 && (
        <p className="day-head-warn time">⏰ {timeIssues} chỗ giờ giấc không khớp, xem bên dưới</p>
      )}
    </section>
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
