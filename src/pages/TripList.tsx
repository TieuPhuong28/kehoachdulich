import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Booking, Trip } from '../data/db';
import { dayCount, formatDate, todayISO, useBookingsByTrip, useMoneyByTrip, useStopCounts, useTrips, useWishStats, type WishStats } from '../data/repo';
import { shortVND } from '../lib/money';
import { coverOf, coverStyle } from '../lib/covers';
import { exportData, importData, lastBackupAt } from '../lib/backup';
import { alertText, prepAlerts } from '../lib/prep';

const BACKUP_REMIND_DAYS = 14;

export default function TripList() {
  const trips = useTrips();
  const counts = useStopCounts();
  const wishStats = useWishStats();
  const money = useMoneyByTrip();
  const bookings = useBookingsByTrip();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string>();

  const last = lastBackupAt();
  const needBackup =
    !!trips?.length && (!last || Date.now() - last > BACKUP_REMIND_DAYS * 86_400_000);

  const today = todayISO();
  // Sắp tới: gần nhất lên đầu. Đã đi: mới nhất lên đầu.
  const upcoming = (trips ?? []).filter((t) => t.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = (trips ?? []).filter((t) => t.endDate < today);

  async function onImport(file: File | undefined) {
    if (!file) return;
    try {
      const r = await importData(file, (t) =>
        confirm(`Chuyến đi "${t.name}" đã có trên máy.\n\nOK = thay bằng bản trong file\nHuỷ = giữ cả hai`)
          ? 'replace'
          : 'copy',
      );
      setMessage(`Đã nhập: ${r.added} mới, ${r.replaced} thay thế, ${r.copied} bản sao.`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="page">
      <header className="topbar">
        <h1 className="grow">Chuyến đi của mình</h1>
        <Link to="/settings" className="btn small" aria-label="Cài đặt">
          ⚙️ Cài đặt
        </Link>
      </header>

      {needBackup && (
        <div className="notice">
          {last
            ? `Lần sao lưu gần nhất: ${new Date(last).toLocaleDateString('vi-VN')}.`
            : 'Bạn chưa sao lưu lần nào.'}{' '}
          Dữ liệu chỉ nằm trên máy này, nên sao lưu thường xuyên.
          <button className="btn small" onClick={() => exportData()}>
            Sao lưu ngay
          </button>
        </div>
      )}
      {message && (
        <div className="notice info" onClick={() => setMessage(undefined)}>
          {message}
        </div>
      )}

      {trips === undefined ? null : trips.length === 0 ? (
        <div className="empty">
          <p>Chưa có chuyến đi nào.</p>
          <p className="muted">Tạo chuyến đi đầu tiên, hoặc nhập file người thân gửi cho bạn.</p>
        </div>
      ) : (
        <>
          <TripSection title="Sắp tới" trips={upcoming} counts={counts} wishStats={wishStats} money={money} bookings={bookings} today={today} />
          <TripSection title="Đã đi" trips={past} counts={counts} wishStats={wishStats} money={money} today={today} />
        </>
      )}

      <div className="actions">
        <Link to="/trip/new" className="btn primary">
          + Chuyến đi mới
        </Link>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          Nhập file
        </button>
        {!!trips?.length && (
          <button className="btn" onClick={() => exportData()}>
            Sao lưu tất cả
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => onImport(e.target.files?.[0])}
        />
      </div>
    </div>
  );
}

function TripSection({
  title,
  trips,
  counts,
  wishStats,
  money,
  bookings,
  today,
}: {
  title: string;
  trips: Trip[];
  counts?: Map<string, number>;
  wishStats?: Map<string, WishStats>;
  money?: Map<string, { planned: number; actual: number }>;
  bookings?: Map<string, Booking[]>;
  today: string;
}) {
  if (trips.length === 0) return null;
  return (
    <section>
      <h2 className="section-label">{title}</h2>
      <ul className="cards">
        {trips.map((t) => {
          const cover = coverOf(t);
          const stops = counts?.get(t.id) ?? 0;
          const ws = wishStats?.get(t.id);
          const m = money?.get(t.id);
          // Chuyến chưa đi: tiền dự kiến. Đang đi / đã đi: tiền đã chi
          const moneyText = !m ? '' : t.startDate > today ? (m.planned ? `KH ${shortVND(m.planned)}` : '') : m.actual ? shortVND(m.actual) : '';
          // Chuyến đã đi thì mở thẳng màn Tổng kết
          // Chuyến chưa đi: nhắc việc chuẩn bị còn thiếu
          const todo = bookings && t.startDate > today ? alertText(prepAlerts(t, bookings.get(t.id) ?? [])) : '';
          const href = t.endDate < today ? `/trip/${t.id}/summary` : `/trip/${t.id}`;
          return (
            <li key={t.id}>
              <Link to={href} className="card trip-card">
                <span className="cover" style={coverStyle(cover)} aria-hidden>
                  {cover.emoji}
                </span>
                <span className="trip-text">
                  <strong>{t.name}</strong>
                  <span className="muted small">
                    {t.destination && `${t.destination} · `}
                    {formatDate(t.startDate).slice(0, 5)} – {formatDate(t.endDate)} · {dayCount(t.startDate, t.endDate)} ngày
                  </span>
                  <span className="badge-row">
                    <TripChip trip={t} stops={stops} today={today} hasWishes={!!ws?.total} />
                    {ws && ws.total > 0 && t.endDate >= today && <span className="chip gold">⭐ {ws.total} muốn làm</span>}
                    {ws && ws.total > 0 && t.endDate < today && (
                      <>
                        <span className="chip gold">
                          🏆 {ws.done}/{ws.total}
                        </span>
                        {ws.food > 0 && <span className="chip gold">🍜 {ws.food} món</span>}
                        {ws.checkin > 0 && <span className="chip gold">📸 {ws.checkin}</span>}
                      </>
                    )}
                    {moneyText && <span className="chip money">💰 {moneyText}</span>}
                  </span>
                  {todo && <span className="todo-line">⚠ {todo}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TripChip({ trip, stops, today, hasWishes }: { trip: Trip; stops: number; today: string; hasWishes: boolean }) {
  if (trip.endDate < today) return hasWishes ? null : <span className="chip gray">{stops} điểm</span>;
  if (trip.startDate <= today) {
    return <span className="chip hot">Đang đi · ngày {dayCount(trip.startDate, today)}</span>;
  }
  const left = dayCount(today, trip.startDate) - 1;
  return <span className="chip">{left === 1 ? 'Ngày mai' : `Còn ${left} ngày`}</span>;
}
