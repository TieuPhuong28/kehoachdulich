import { useState } from 'react';
import type { Trip } from '../data/db';
import { Link } from 'react-router-dom';
import { dayCount, formatDate, setPacked, todayISO, useBookings, usePacking } from '../data/repo';
import { prepAlerts } from '../lib/prep';
import BookingList from './BookingList';
import PackingList from './PackingList';

/** 🎒 Chuẩn bị: đặt chỗ và đồ mang, dùng chung cho cả chuyến đi. */
export default function PrepareTab({ trip }: { trip: Trip }) {
  const bookings = useBookings(trip.id);
  const items = usePacking(trip.id);
  const [allItems, setAllItems] = useState(false);
  if (bookings === undefined || items === undefined) return null;

  const alerts = prepAlerts(trip, bookings);
  const daysLeft = dayCount(todayISO(), trip.startDate) - 1;
  const soon = trip.startDate > todayISO() && daysLeft <= 21;
  const done = items.filter((i) => i.packed).length;
  const left = items.filter((i) => !i.packed);

  return (
    <div className="tab-body">
      {(alerts.pending.length > 0 || alerts.noReturn || alerts.noLodging) && (
        <div className="notice prep-alert">
          <b>⚠ Cần làm sớm</b>
          <ul>
            {alerts.pending.length > 0 && (
              <li>
                {alerts.pending.length} chỗ chưa đặt: {alerts.pending.map((b) => b.title).join(', ')}
                {soon && ' (đi dịp đông khách, nên đặt sớm)'}
              </li>
            )}
            {alerts.noReturn && (
              <li>
                Chưa có xe/vé chiều về ngày {formatDate(trip.endDate).slice(0, 5)}.{' '}
                <Link to={`/trip/${trip.id}/booking/new?date=${trip.endDate}`}>+ Thêm chiều về</Link>
              </li>
            )}
            {alerts.noLodging && (
              <li>
                Chưa có chỗ ở. <Link to={`/trip/${trip.id}/booking/new?kind=hotel`}>+ Thêm chỗ ở</Link>
              </li>
            )}
          </ul>
        </div>
      )}

      <h2 className="sec">
        <span>Đặt chỗ · {bookings.length}</span>
      </h2>
      <BookingList trip={trip} />

      <h2 className="sec">
        <span>
          Đồ mang · {done}/{items.length}
        </span>
        {items.length > 0 && (
          <button className="btn small ghost" onClick={() => setAllItems((v) => !v)}>
            {allItems ? 'Thu gọn' : 'Xem tất cả ›'}
          </button>
        )}
      </h2>
      {allItems || items.length === 0 ? (
        <PackingList tripId={trip.id} />
      ) : (
        <div className="card checklist">
          <div className="progress" role="progressbar" aria-valuenow={done} aria-valuemax={items.length}>
            <i style={{ width: `${(done / items.length) * 100}%` }} />
          </div>
          {left.length === 0 ? (
            <p className="small">🎉 Đã chuẩn bị đủ đồ.</p>
          ) : (
            <ul>
              {left.slice(0, 4).map((item) => (
                <li key={item.id}>
                  <label>
                    <input type="checkbox" checked={false} onChange={() => setPacked(item.id, true)} />
                    <span>{item.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {left.length > 4 && <p className="muted small">Còn {left.length - 4} món nữa chưa chuẩn bị</p>}
        </div>
      )}
    </div>
  );
}
