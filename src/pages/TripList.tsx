import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Booking, Trip } from '../data/db';
import { dayCount, formatDate, todayISO, useBookingsByTrip, useMoneyByTrip, useStopCounts, useTrips, useWishStats, type WishStats } from '../data/repo';
import { shortVND } from '../lib/money';
import { coverOf, coverStyle } from '../lib/covers';
import { exportData, importData, lastBackupAt } from '../lib/backup';
import { alertText, prepAlerts } from '../lib/prep';
import NextTripCard from '../components/NextTripCard';
import { createSampleTrip } from '../lib/sampleTrip';

const BACKUP_REMIND_DAYS = 14;

export default function TripList() {
  const trips = useTrips();
  const counts = useStopCounts();
  const wishStats = useWishStats();
  const money = useMoneyByTrip();
  const bookings = useBookingsByTrip();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string>();
  const menuRef = useRef<HTMLDetailsElement>(null);

  // Menu ⋯: bấm ra ngoài hoặc nhấn Esc thì đóng
  useEffect(() => {
    const close = (e: Event) => {
      const menu = menuRef.current;
      if (!menu?.open) return;
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menu.contains(e.target as Node)) menu.open = false;
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, []);

  const last = lastBackupAt();
  const needBackup =
    !!trips?.length && (!last || Date.now() - last > BACKUP_REMIND_DAYS * 86_400_000);

  const today = todayISO();
  // Sắp tới: gần nhất lên đầu. Đã đi: mới nhất lên đầu.
  const upcoming = (trips ?? []).filter((t) => t.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = (trips ?? []).filter((t) => t.endDate < today);
  // Thẻ lớn: chuyến đang đi, không có thì chuyến gần nhất sắp tới
  const next = upcoming[0];
  const otherUpcoming = upcoming.slice(1);
  const closeMenu = () => menuRef.current?.removeAttribute('open');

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
    <div className="page home">
      <header className="topbar">
        <div className="grow home-title">
          <span className="greeting">{greeting()}</span>
          <h1>Chuyến đi của mình</h1>
        </div>
        <details className="menu" ref={menuRef}>
          <summary className="btn small" aria-label="Thêm lựa chọn">
            ⋯
          </summary>
          <div className="menu-list">
            <button onClick={() => (closeMenu(), fileRef.current?.click())}>📥 Nhập file</button>
            {!!trips?.length && <button onClick={() => (closeMenu(), exportData())}>💾 Sao lưu tất cả</button>}
            <Link to="/guide">📖 Hướng dẫn</Link>
            <Link to="/settings">⚙️ Cài đặt</Link>
          </div>
        </details>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => onImport(e.target.files?.[0])}
        />
      </header>

      {needBackup && (
        <button className="backup-line" onClick={() => exportData()}>
          <span>💾</span>
          <span className="grow">
            {last ? `Sao lưu lần cuối ${new Date(last).toLocaleDateString('vi-VN')}` : 'Chưa sao lưu lần nào'} · dữ liệu chỉ nằm trên máy này
          </span>
          <b>Sao lưu</b>
        </button>
      )}
      {message && (
        <div className="notice info" onClick={() => setMessage(undefined)}>
          {message}
        </div>
      )}

      {trips === undefined ? null : trips.length === 0 ? (
        <WelcomeEmpty today={today} onImport={() => fileRef.current?.click()} />
      ) : (
        <>
          {next && <NextTripCard key={next.id} trip={next} today={today} />}
          <TripSection title="Sắp tới" trips={otherUpcoming} counts={counts} wishStats={wishStats} money={money} bookings={bookings} today={today} />
          <PastTrips trips={past} wishStats={wishStats} counts={counts} />
        </>
      )}

      <Link to="/trip/new" className="fab">
        + Chuyến đi mới
      </Link>
    </div>
  );
}

/** Lời chào theo giờ Việt Nam */
function greeting() {
  const h = Number(new Date().toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' }));
  if (h >= 4 && h < 11) return 'Chào buổi sáng ☀️';
  if (h >= 11 && h < 13) return 'Chào buổi trưa 🌤️';
  if (h >= 13 && h < 18) return 'Chào buổi chiều ⛅';
  return 'Chào buổi tối 🌙';
}

const PAST_SHOWN = 3;

/** Chuyến đã đi: mỗi chuyến một dòng nhỏ, mặc định 3 chuyến gần nhất */
function PastTrips({ trips, wishStats, counts }: { trips: Trip[]; wishStats?: Map<string, WishStats>; counts?: Map<string, number> }) {
  const [all, setAll] = useState(false);
  if (!trips.length) return null;
  const sorted = [...trips].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const shown = all ? sorted : sorted.slice(0, PAST_SHOWN);
  return (
    <section>
      <h2 className="section-label">Đã đi · {trips.length} chuyến</h2>
      <MemoryStats trips={trips} wishStats={wishStats} />
      <ul className="past-list">
        {shown.map((t) => {
          const cover = coverOf(t);
          const ws = wishStats?.get(t.id);
          const stops = counts?.get(t.id) ?? 0;
          return (
            <li key={t.id}>
              <Link to={`/trip/${t.id}/summary`}>
                <span className="cover mini" style={coverStyle(cover)} aria-hidden>
                  {cover.emoji}
                </span>
                <span className="grow past-text">
                  <b>{t.name}</b>
                  <span className="muted small">
                    {formatDate(t.startDate).slice(0, 5)} – {formatDate(t.endDate)}
                    {ws && ws.total > 0 ? ` · 🏆 ${ws.done}/${ws.total}` : stops ? ` · ${stops} điểm` : ''}
                  </span>
                </span>
                <span className="muted">›</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {sorted.length > PAST_SHOWN && (
        <button className="see-all" onClick={() => setAll((v) => !v)}>
          {all ? 'Thu gọn' : `Xem tất cả ${sorted.length} chuyến`}
        </button>
      )}
    </section>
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

/**
 * Số liệu kỷ niệm của các chuyến đã đi: số chuyến, số nơi (theo "Điểm đến", không có thì theo tên chuyến),
 * số món đã ăn và số mục Muốn làm đã đạt (🏆).
 */
function MemoryStats({ trips, wishStats }: { trips: Trip[]; wishStats?: Map<string, WishStats> }) {
  // Không ghi Điểm đến thì lấy tên chuyến (thường là tên nơi: "Phú Quốc", "Huế")
  const places = new Set(trips.map((t) => (t.destination.trim() || t.name.trim()).toLowerCase()).filter(Boolean)).size;
  let foods = 0;
  let done = 0;
  for (const t of trips) {
    const ws = wishStats?.get(t.id);
    foods += ws?.food ?? 0;
    done += ws?.done ?? 0;
  }
  const items = [
    { n: trips.length, label: 'chuyến' },
    places > 0 && { n: places, label: 'nơi' },
    foods > 0 && { n: foods, label: 'món đã ăn' },
    done > 0 && { n: done, label: '🏆 đã đạt' },
  ].filter((x): x is { n: number; label: string } => !!x);
  if (items.length < 2) return null;
  return (
    <div className="memory-stats" aria-label="Kỷ niệm các chuyến đã đi">
      {items.map((x) => (
        <div key={x.label}>
          <b>{x.n}</b>
          <span>{x.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Trang chủ khi chưa có chuyến: 3 cách bắt đầu */
function WelcomeEmpty({ today, onImport }: { today: string; onImport: () => void }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  async function sample() {
    setBusy(true);
    try {
      navigate(`/trip/${await createSampleTrip(today)}`);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="welcome">
      <div className="welcome-hero" aria-hidden>
        🧳
      </div>
      <h2>Bắt đầu chuyến đi đầu tiên</h2>
      <p className="muted">Lên lịch từng ngày, ghi món muốn ăn, đặt chỗ, đồ mang và chi phí. Mọi thứ lưu ngay trên máy này.</p>
      <Link to="/trip/new" className="btn primary">
        + Tạo chuyến đi
      </Link>
      <p className="welcome-tip small">
        ✨ Tạo xong, bấm <b>AI lên lịch</b> trong chuyến để AI gợi ý điểm đi từng ngày.
      </p>
      <div className="welcome-alt">
        <button className="btn" onClick={sample} disabled={busy}>
          {busy ? 'Đang tạo…' : '👀 Xem thử chuyến mẫu'}
        </button>
        <button className="btn" onClick={onImport}>
          📥 Nhập file người thân gửi
        </button>
      </div>
      <Link to="/guide" className="welcome-guide small">
        📖 Lần đầu dùng? Đọc hướng dẫn sử dụng
      </Link>
    </section>
  );
}
