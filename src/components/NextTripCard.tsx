// Thẻ lớn "Chuyến tiếp theo" ở đầu trang chủ.
// Trước chuyến: đếm ngược + tiến độ chuẩn bị. Đang đi: điểm tiếp theo hôm nay + nút Chỉ đường.
// Cả hai: tiền dự kiến / đã chi.
import { Link } from 'react-router-dom';
import type { Expense, Trip } from '../data/db';
import { isPending } from '../data/db';
import { dayCount, formatDate, moneyTotals, useBookings, useExpenses, usePacking, useStops } from '../data/repo';
import { coverOf, coverStyle } from '../lib/covers';
import { directionsUrl } from '../lib/gmaps';
import { formatVND, perPersonText, shortVND } from '../lib/money';
import { alertText, prepAlerts } from '../lib/prep';
import { iconOf, range, useTripWeather, warningsOf } from '../lib/weather';

export default function NextTripCard({ trip, today }: { trip: Trip; today: string }) {
  const stops = useStops(trip.id);
  const bookings = useBookings(trip.id);
  const packing = usePacking(trip.id);
  const expenses = useExpenses(trip.id);
  const ongoing = trip.startDate <= today;
  const dayIndex = ongoing ? dayCount(trip.startDate, today) - 1 : -1;
  // Thời tiết hôm nay (đang đi) hoặc ngày đầu (sắp đi). Có lưu tạm trên máy, không gọi lại mỗi lần mở
  const days = dayCount(trip.startDate, trip.endDate);
  const weather = useTripWeather(
    stops ? trip.startDate : undefined,
    Array.from({ length: days }, (_, d) => (stops ?? []).filter((s) => s.day === d).map((s) => ({ lat: s.lat, lng: s.lng }))),
    trip.destination,
    trip.place,
  );
  if (!stops || !bookings || !packing || !expenses) return <div className="next-trip loading" aria-hidden />;

  const cover = coverOf(trip);
  const w = weather.days[Math.max(0, dayIndex)];
  const warn = w ? warningsOf(w)[0] : undefined;
  const daysLeft = dayCount(today, trip.startDate) - 1;
  const href = `/trip/${trip.id}`;

  return (
    <section className="next-trip" aria-label={ongoing ? 'Chuyến đang đi' : 'Chuyến tiếp theo'}>
      <Link to={href} className="nt-cover" style={coverStyle(cover)}>
        <span className="nt-emoji" aria-hidden>
          {cover.emoji}
        </span>
        <span className="nt-badge">
          {ongoing ? `Đang đi · Ngày ${dayIndex + 1}` : daysLeft <= 1 ? 'Ngày mai đi' : `Còn ${daysLeft} ngày`}
        </span>
        {w && (
          <span className="nt-weather" title={ongoing ? 'Thời tiết hôm nay' : 'Thời tiết ngày đầu'}>
            {iconOf(w)} {w.mode === 'climate' && '~'}
            {range(w)}
            {w.rainPct !== undefined && w.rainPct >= 30 && <small> · mưa {w.rainPct}%</small>}
          </span>
        )}
        <span className="nt-title">
          <strong>{trip.name}</strong>
          <span>
            {trip.destination && `${trip.destination} · `}
            {formatDate(trip.startDate).slice(0, 5)} – {formatDate(trip.endDate)} · {dayCount(trip.startDate, trip.endDate)} ngày
          </span>
        </span>
      </Link>

      <div className="nt-body">
        {warn && <p className="nt-warn">⚠ {ongoing ? 'Hôm nay' : 'Ngày đầu'}: {warn}</p>}
        {ongoing ? (
          <TodayRow trip={trip} stops={stops.filter((s) => s.day === dayIndex)} />
        ) : (
          <PrepRow
            href={`${href}?tab=prepare`}
            booked={bookings.filter((b) => !isPending(b)).length}
            bookingTotal={bookings.length}
            packed={packing.filter((p) => p.packed).length}
            packTotal={packing.length}
            todo={alertText(prepAlerts(trip, bookings))}
          />
        )}
        <MoneyRow href={`${href}?tab=money`} expenses={expenses} ongoing={ongoing} dayIndex={dayIndex} budget={trip.budget} people={trip.people} />
        <Link to={href} className="nt-open">
          {ongoing ? 'Mở lịch trình hôm nay' : 'Mở chuyến đi'} ›
        </Link>
      </div>
    </section>
  );
}

/** Thanh tiến độ nhỏ, 0–1 */
function Bar({ value, over }: { value: number; over?: boolean }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <span className={`nt-bar${over ? ' over' : ''}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${pct}%` }} />
    </span>
  );
}

function PrepRow({
  href,
  booked,
  bookingTotal,
  packed,
  packTotal,
  todo,
}: {
  href: string;
  booked: number;
  bookingTotal: number;
  packed: number;
  packTotal: number;
  todo: string;
}) {
  const total = bookingTotal + packTotal;
  const done = booked + packed;
  const parts = [
    bookingTotal > 0 && `Đặt chỗ ${booked}/${bookingTotal}`,
    packTotal > 0 && `Đồ mang ${packed}/${packTotal}`,
  ].filter(Boolean);
  return (
    <Link to={href} className="nt-row">
      <span className="nt-icon" aria-hidden>
        🎒
      </span>
      <span className="nt-main">
        <span className="nt-line">
          <b>Chuẩn bị</b>
          <span className="muted">{total ? parts.join(' · ') : 'Chưa có đặt chỗ, đồ mang'}</span>
        </span>
        {total > 0 && <Bar value={done / total} />}
        {todo ? <span className="nt-todo">⚠ Còn: {todo}</span> : total > 0 && done === total && <span className="nt-ok">✓ Đã chuẩn bị xong</span>}
      </span>
      <span className="nt-chev">›</span>
    </Link>
  );
}

function TodayRow({ trip, stops }: { trip: Trip; stops: { id: string; name: string; time?: string; visitedAt?: number; lat: number; lng: number }[] }) {
  const next = stops.find((s) => !s.visitedAt);
  const visited = stops.filter((s) => s.visitedAt).length;
  if (!stops.length) {
    return (
      <Link to={`/trip/${trip.id}`} className="nt-row">
        <span className="nt-icon" aria-hidden>
          📍
        </span>
        <span className="nt-main">
          <b>Hôm nay chưa có điểm nào</b>
          <span className="muted small">Thêm điểm hoặc nhờ AI lên lịch</span>
        </span>
        <span className="nt-chev">›</span>
      </Link>
    );
  }
  if (!next) {
    return (
      <div className="nt-row">
        <span className="nt-icon" aria-hidden>
          🎉
        </span>
        <span className="nt-main">
          <b>Đã đi hết {stops.length} điểm hôm nay</b>
          <span className="muted small">Nghỉ ngơi thôi!</span>
        </span>
      </div>
    );
  }
  return (
    <div className="nt-row">
      <span className="nt-icon" aria-hidden>
        📍
      </span>
      <span className="nt-main">
        <span className="muted small">
          Điểm tiếp theo · {visited}/{stops.length} đã tới
        </span>
        <b>
          {next.time && `${next.time} · `}
          {next.name}
        </b>
      </span>
      <a className="btn small primary" href={directionsUrl(next.lat, next.lng)} target="_blank" rel="noreferrer">
        Chỉ đường
      </a>
    </div>
  );
}

/**
 * Tiền: trước chuyến hiện dự kiến; đang đi hiện đã chi kèm thanh, và đã chi hôm nay.
 * Có ngân sách thì so với ngân sách, không thì so với dự kiến. Đi từ 2 người: thêm tiền mỗi người.
 * Chưa có gì thì mời thêm, không hiện "0đ".
 */
function MoneyRow({
  href,
  expenses,
  ongoing,
  dayIndex,
  budget,
  people,
}: {
  href: string;
  expenses: Expense[];
  ongoing: boolean;
  dayIndex: number;
  budget?: number;
  people?: number;
}) {
  const { planned, actual } = moneyTotals(expenses);
  if (!planned && !actual && !budget) {
    return (
      <Link to={href} className="nt-row">
        <span className="nt-icon" aria-hidden>
          💰
        </span>
        <span className="nt-main">
          <b>Chưa có dự trù chi phí</b>
        </span>
        <span className="nt-add">+ Thêm</span>
      </Link>
    );
  }
  const target = budget || planned;
  const todaySpent = ongoing ? moneyTotals(expenses.filter((e) => e.day === dayIndex)).actual : 0;
  const showSpent = ongoing || (actual > 0 && !planned && !budget);
  const shown = showSpent ? actual : planned;
  const over = target > 0 && shown > target;
  const each = perPersonText(showSpent ? actual : planned || budget || 0, people);
  return (
    <Link to={href} className="nt-row">
      <span className="nt-icon" aria-hidden>
        💰
      </span>
      <span className="nt-main">
        <span className="nt-line">
          {showSpent ? (
            <b className={over ? 'over' : ''}>Đã chi {shortVND(actual)}</b>
          ) : planned ? (
            <b className={over ? 'over' : ''}>Dự kiến {formatVND(planned)}</b>
          ) : (
            <b>Chưa xếp khoản nào</b>
          )}
          {target > 0 && <span className="muted">/ {budget ? 'ngân sách' : 'dự kiến'} {shortVND(target)}</span>}
        </span>
        {target > 0 && <Bar value={shown / target} over={over} />}
        {(ongoing || each) && (
          <span className="muted small">{[ongoing && `Hôm nay đã chi ${shortVND(todaySpent)}`, each && `👥 ${each}`].filter(Boolean).join(' · ')}</span>
        )}
        {over && (
          <span className="nt-todo">
            {showSpent ? 'Vượt' : 'Kế hoạch vượt'} {budget ? 'ngân sách' : 'dự kiến'} {shortVND(shown - target)}
          </span>
        )}
      </span>
      <span className="nt-chev">›</span>
    </Link>
  );
}
