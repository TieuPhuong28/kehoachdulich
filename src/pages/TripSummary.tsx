import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { dayColor } from '../components/MapView';
import SummaryMap, { type Placed } from '../components/SummaryMap';
import { KIND_INFO, Trophy } from '../components/WishList';
import { CategoryBars, MoneySummary } from '../components/MoneyTab';
import type { Stop, Wish } from '../data/db';
import { dayCount, dayLabel, formatDate, moneyTotals, useExpenses, useStops, useTrip, useWishes, wishStats } from '../data/repo';
import { shortVND } from '../lib/money';
import { exportData } from '../lib/backup';
import { coverOf, coverStyle } from '../lib/covers';
import { formatKm, legsFor } from '../lib/travel';
import { iconOf, range, useTripWeather } from '../lib/weather';
import { NotFound } from './TripForm';

const clock = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
const ACH_ICON: Record<Wish['kind'], string> = { place: '🏞️', food: '🍜', checkin: '📸' };

export default function TripSummary() {
  const { id } = useParams();
  const trip = useTrip(id);
  const stops = useStops(id);
  const wishes = useWishes(id);
  const expenses = useExpenses(id);
  const [km, setKm] = useState<number>();

  const days = trip ? dayCount(trip.startDate, trip.endDate) : 0;
  // Điểm đã tới của từng ngày, theo thứ tự đã tới
  const visitedByDay: Stop[][] = Array.from({ length: days }, (_, d) =>
    (stops ?? []).filter((s) => s.day === d && s.visitedAt).sort((a, b) => a.visitedAt! - b.visitedAt!),
  );
  const weather = useTripWeather(
    trip && stops ? trip.startDate : undefined,
    Array.from({ length: days }, (_, d) => (stops ?? []).filter((s) => s.day === d).map((s) => ({ lat: s.lat, lng: s.lng }))),
    trip?.destination,
    trip?.place,
  );

  // Tổng quãng đường giữa các điểm đã tới, cộng từng ngày
  const kmKey = visitedByDay.map((d) => d.map((s) => s.id).join()).join('|');
  useEffect(() => {
    let alive = true;
    Promise.all(visitedByDay.map((d) => legsFor(d))).then((all) => {
      if (alive) setKm(all.flat().reduce((sum, l) => sum + l.km, 0));
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kmKey]);

  if (trip === undefined || stops === undefined || wishes === undefined || expenses === undefined) return null;
  if (!trip) return <NotFound />;

  const cover = coverOf(trip);
  const stats = wishStats(wishes);
  const visitedCount = visitedByDay.flat().length;
  const stopById = new Map(stops.map((s) => [s.id, s]));

  // Vị trí của từng mục Muốn làm: điểm đạt được, hoặc vị trí riêng của mục
  const locate = (w: Wish): Placed | undefined => {
    const at = (w.doneStopId && stopById.get(w.doneStopId)) || stops.find((s) => s.wishId === w.id);
    if (at) return { wish: w, lat: at.lat, lng: at.lng };
    if (w.lat !== undefined && w.lng !== undefined) return { wish: w, lat: w.lat, lng: w.lng };
    return undefined;
  };
  const done = wishes.filter((w) => w.done);
  const undone = wishes.filter((w) => !w.done);
  const achieved = done.map(locate).filter((p): p is Placed => !!p);
  const missed = undone.filter((w) => w.kind !== 'food').map(locate).filter((p): p is Placed => !!p);
  const nothingYet = visitedCount === 0 && done.length === 0;

  return (
    <div className="page summary">
      <header className="topbar">
        <Link to={`/trip/${trip.id}`} className="back icon" aria-label="Về chuyến đi">
          ‹
        </Link>
        <div className="title">
          <h1>Tổng kết chuyến đi</h1>
        </div>
        <button className="btn small" onClick={() => exportData(trip.id)}>
          Gửi
        </button>
      </header>

      <div className="sum-hero" style={coverStyle(cover)}>
        <span className="small">
          {cover.emoji} {formatDate(trip.startDate)} – {formatDate(trip.endDate)} · {days} ngày
        </span>
        <b>{trip.name}</b>
        {trip.destination && <span className="small">{trip.destination}</span>}
      </div>

      <div className="stats">
        <div>
          <b>{visitedCount}</b>điểm đã tới
        </div>
        <div>
          <b>{km === undefined ? '…' : formatKm(km).replace(' km', '')}</b>
          {km !== undefined && km < 1 ? 'đã đi' : 'km đã đi'}
        </div>
        <div>
          <b>{stats.food}</b>món đã ăn
        </div>
        <div>
          <b>{stats.checkin}</b>check-in
        </div>
      </div>

      {nothingYet && (
        <p className="notice">
          <span>
            Chưa có gì để tổng kết. Trong chuyến đi, bấm <b>"Đã tới"</b> ở mỗi điểm và đánh dấu các mục Muốn làm nhé.
          </span>
        </p>
      )}

      <SummaryMap days={visitedByDay} achieved={achieved} missed={missed} />
      <div className="legend2">
        {Array.from({ length: days }, (_, d) => (
          <span key={d}>
            <i style={{ background: dayColor(d) }} />
            Ngày {d + 1}
          </span>
        ))}
        <span>🏆🍜📸 thành tựu</span>
        {missed.length > 0 && <span>? chưa tới</span>}
      </div>

      {wishes.length > 0 && <Trophy wishes={wishes} compact />}

      <h2 className="sec">
        <span>Hành trình từng ngày</span>
      </h2>
      <div className="card timeline">
        {Array.from({ length: days }, (_, d) => {
          const planned = stops.filter((s) => s.day === d);
          const w = weather.days[d];
          const spent = expenses.filter((e) => e.day === d).reduce((sum, e) => sum + (e.actual ?? 0), 0);
          return (
            <section key={d}>
              <h3 style={{ color: dayColor(d) }}>
                Ngày {d + 1} · {dayLabel(trip.startDate, d)}
                {w && (
                  <span className="muted small">
                    {' '}
                    · {iconOf(w)} {range(w)}
                  </span>
                )}
                {spent > 0 && <span className="muted small"> · 💰 {shortVND(spent)}</span>}
              </h3>
              {planned.length === 0 ? (
                <p className="muted small">Không có điểm nào.</p>
              ) : (
                <ul>
                  {[...visitedByDay[d], ...planned.filter((s) => !s.visitedAt)].map((s) => {
                    const foods = done.filter((x) => x.kind === 'food' && x.doneStopId === s.id);
                    const badge = done.find((x) => x.kind !== 'food' && (x.doneStopId === s.id || s.wishId === x.id));
                    return (
                      <li key={s.id} className={s.visitedAt ? '' : 'miss'}>
                        <i style={{ background: dayColor(d) }} />
                        <span className="grow">
                          {s.name}
                          {badge && ` ${badge.kind === 'checkin' ? '📸' : '🏆'}`}
                          {foods.length > 0 && <span className="food"> · 🍜 {foods.map((f) => f.name.toLowerCase()).join(', ')}</span>}
                        </span>
                        <span className="muted small">{s.visitedAt ? clock(s.visitedAt) : 'chưa tới'}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {wishes.length > 0 && (
        <>
          <h2 className="sec">
            <span>Thành tựu</span>
            <span className="small">
              {stats.done}/{stats.total}
            </span>
          </h2>
          <div className="ach">
            {[...done, ...undone].map((w) => (
              <div key={w.id} className={w.done ? '' : 'off'} title={w.doneNote}>
                <b>{w.done ? ACH_ICON[w.kind] : '?'}</b>
                {w.name}
              </div>
            ))}
          </div>
        </>
      )}

      {expenses.length > 0 && (
        <>
          <h2 className="sec">
            <span>Chi tiêu</span>
          </h2>
          <MoneySummary totals={moneyTotals(expenses)} budget={trip.budget} people={trip.people} />
          <CategoryBars totals={moneyTotals(expenses)} />
        </>
      )}

      {undone.length > 0 && (
        <>
          <h2 className="sec">
            <span>Để dành lần sau</span>
          </h2>
          <div className="card later">
            <p>{undone.map((w) => `${KIND_INFO[w.kind].icon} ${w.name}`).join(' · ')}</p>
            <Link to={`/trip/new?copyFrom=${trip.id}`} className="btn small">
              Chép sang một chuyến đi mới
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
