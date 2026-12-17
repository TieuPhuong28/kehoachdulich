import { useState } from 'react';
import { Link } from 'react-router-dom';
import { isPending, type Booking, type BookingKind, type Trip } from '../data/db';
import { dayCount, setBookingStatus, useBookings, useExpenses, weekdayDate } from '../data/repo';
import { formatVND } from '../lib/money';

export const KINDS: { id: BookingKind; icon: string; label: string }[] = [
  { id: 'flight', icon: '✈️', label: 'Bay' },
  { id: 'train', icon: '🚆', label: 'Tàu' },
  { id: 'bus', icon: '🚌', label: 'Xe' },
  { id: 'hotel', icon: '🏨', label: 'Ở' },
  { id: 'other', icon: '📌', label: 'Khác' },
];
export const kindOf = (k: BookingKind) => KINDS.find((x) => x.id === k) ?? KINDS[KINDS.length - 1];

/** 'T7, 27/12 · 06:15', hoặc với khách sạn '27/12 → 29/12 · 2 đêm' */
export function bookingWhen(b: Booking): string {
  if (!b.datetime) return '';
  const date = b.datetime.slice(0, 10);
  const time = b.datetime.slice(11, 16);
  if (b.kind === 'hotel' && b.endDate && b.endDate > date) {
    const nights = dayCount(date, b.endDate) - 1;
    const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
    return `${dm(date)} → ${dm(b.endDate)} · ${nights} đêm${time ? ` · nhận phòng ${time}` : ''}`;
  }
  return [weekdayDate(date), time].filter(Boolean).join(' · ');
}

export default function BookingList({ trip }: { trip: Trip }) {
  const bookings = useBookings(trip.id);
  const expenses = useExpenses(trip.id);
  const [viewing, setViewing] = useState<string>();
  const [toast, setToast] = useState<string>();

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setToast(`Đã copy mã ${code}`);
    } catch {
      setToast('Không copy được, hãy giữ ngón tay lên mã để copy.');
    }
    setTimeout(() => setToast(undefined), 2000);
  }

  if (bookings === undefined) return null;

  return (
    <div className="tab-body">
      {bookings.length === 0 ? (
        <div className="empty">
          <p>Chưa có đặt chỗ nào.</p>
          <p className="muted">Lưu vé máy bay, tàu, xe, khách sạn ở đây để mở nhanh khi cần.</p>
        </div>
      ) : (
        <ul className="cards">
          {bookings.map((b) => {
            const kind = kindOf(b.kind);
            const money = expenses?.find((e) => e.bookingId === b.id);
            return (
              <li key={b.id} className={`card booking${isPending(b) ? ' pending' : ''}`}>
                <span className="bicon" aria-label={kind.label}>
                  {kind.icon}
                </span>
                <div className="booking-text">
                  <Link to={`/trip/${trip.id}/booking/${b.id}`} className="booking-title">
                    <strong>{b.title}</strong>
                    <span className="edit-hint">Sửa</span>
                  </Link>
                  {b.datetime && <div className="muted small">{bookingWhen(b)}</div>}
                  <div className="status-line">
                    {isPending(b) ? (
                      <>
                        <span className="chip hot">⏳ Chưa đặt</span>
                        <button className="btn tiny" onClick={() => setBookingStatus(b.id, 'booked')}>
                          ✓ Đã đặt xong
                        </button>
                      </>
                    ) : (
                      <span className="chip">✓ Đã đặt</span>
                    )}
                  </div>
                  {b.code && (
                    <div className="small">
                      Mã đặt chỗ{' '}
                      <button className="code" onClick={() => copy(b.code!)} aria-label={`Mã ${b.code}, chạm để copy`}>
                        {b.code}
                      </button>
                    </div>
                  )}
                  {money && (
                    <div className="small booking-money">
                      💰{' '}
                      {money.actual !== undefined
                        ? `Đã trả ${formatVND(money.actual)}${money.planned !== undefined && money.planned !== money.actual ? ` (dự kiến ${formatVND(money.planned)})` : ''}`
                        : `Dự kiến ${formatVND(money.planned ?? 0)} · chưa trả`}
                    </div>
                  )}
                  {b.notes && <div className="small muted pre">{b.notes}</div>}
                  {b.image && (
                    <button className="ticket" onClick={() => setViewing(b.image)} aria-label="Xem ảnh vé">
                      <img src={b.image} alt="" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="actions">
        <Link to={`/trip/${trip.id}/booking/new`} className="btn primary grow">
          + Thêm đặt chỗ
        </Link>
      </div>

      {viewing && (
        <div className="viewer" onClick={() => setViewing(undefined)} role="dialog" aria-label="Ảnh vé">
          <img src={viewing} alt="Ảnh vé" />
          <span className="viewer-close">Chạm để đóng</span>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
