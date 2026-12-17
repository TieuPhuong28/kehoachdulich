import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { KINDS } from '../components/BookingList';
import type { BookingKind, BookingStatus } from '../data/db';
import MoneyInput from '../components/MoneyInput';
import { deleteBooking, saveBooking, saveBookingMoney, useBooking, useBookingExpense, useTrip } from '../data/repo';
import { compressImage } from '../lib/image';
import { NotFound } from './TripForm';

interface FormState {
  kind: BookingKind;
  status: BookingStatus;
  title: string;
  date: string;
  time: string;
  endDate: string;
  code: string;
  notes: string;
  image?: string;
  planned?: number;
  actual?: number;
}

export default function BookingForm() {
  const { id: tripId, bookingId } = useParams();
  const editing = !!bookingId && bookingId !== 'new';
  const trip = useTrip(tripId);
  const booking = useBooking(editing ? bookingId : undefined);
  const money = useBookingExpense(editing ? bookingId : undefined);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const cameraRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<FormState>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  // Điền form một lần khi đã có dữ liệu
  useEffect(() => {
    if (form || !trip) return;
    if (editing) {
      if (!booking || money === undefined) return;
      setForm({
        kind: booking.kind,
        status: booking.status ?? 'booked',
        title: booking.title,
        date: booking.datetime?.slice(0, 10) ?? '',
        time: booking.datetime?.slice(11, 16) ?? '',
        endDate: booking.endDate ?? '',
        code: booking.code ?? '',
        notes: booking.notes ?? '',
        image: booking.image,
        planned: money?.planned,
        actual: money?.actual,
      });
    } else {
      const kind = (KINDS.find((k) => k.id === params.get('kind'))?.id ?? (params.get('date') ? 'bus' : 'flight')) as BookingKind;
      const date = params.get('date') ?? trip.startDate;
      setForm({ kind, status: 'pending', title: '', date, time: '', endDate: trip.endDate, code: '', notes: '' });
    }
  }, [form, trip, booking, money, editing, params]);

  if (trip === undefined || (editing && booking === undefined)) return null;
  if (!trip || (editing && !booking)) return <NotFound />;
  if (!form) return null;

  const back = () => navigate(`/trip/${trip.id}?tab=prepare`, { replace: true });
  const set = (key: keyof FormState) => (e: { target: { value: string } }) =>
    setForm((f) => f && { ...f, [key]: e.target.value });
  const hotel = form.kind === 'hotel';

  async function onImage(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(undefined);
    try {
      const image = await compressImage(file);
      setForm((f) => f && { ...f, image });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (cameraRef.current) cameraRef.current.value = '';
      if (pickRef.current) pickRef.current.value = '';
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form || !trip) return;
    const title = form.title.trim();
    if (!title) return setError('Hãy nhập tiêu đề, ví dụ số hiệu chuyến bay hoặc tên khách sạn.');
    if (hotel && form.date && form.endDate && form.endDate < form.date) {
      return setError('Ngày trả phòng phải sau ngày nhận phòng.');
    }
    const input = {
        kind: form.kind,
        status: form.status,
        title,
        datetime: form.date ? (form.time ? `${form.date}T${form.time}` : form.date) : undefined,
        endDate: hotel && form.endDate ? form.endDate : undefined,
        code: form.code.trim().toUpperCase() || undefined,
        notes: form.notes.trim() || undefined,
        image: form.image,
    };
    const id = await saveBooking(trip.id, input, editing ? bookingId : undefined);
    await saveBookingMoney(trip, { ...input, id, tripId: trip.id }, form.planned, form.actual);
    back();
  }

  async function onDelete() {
    if (!editing || !confirm(`Xoá đặt chỗ "${form?.title}"?${form?.planned !== undefined || form?.actual !== undefined ? ' Khoản tiền của đặt chỗ này cũng bị xoá.' : ''}`)) return;
    await deleteBooking(bookingId);
    back();
  }

  return (
    <div className="page">
      <form className="form" onSubmit={onSubmit}>
        <header className="topbar form-bar">
          <button type="button" className="btn ghost" onClick={back}>
            Huỷ
          </button>
          <h1>{editing ? 'Sửa đặt chỗ' : 'Thêm đặt chỗ'}</h1>
          <button type="submit" className="btn ghost strong" disabled={busy}>
            Lưu
          </button>
        </header>

        <div className="field-group">
          <span className="label">Loại</span>
          <div className="seg">
            {KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                className={form.kind === k.id ? 'on' : ''}
                aria-pressed={form.kind === k.id}
                onClick={() => setForm((f) => f && { ...f, kind: k.id })}
              >
                {k.icon} {k.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <span className="label">Trạng thái</span>
          <div className="seg">
            {(['pending', 'booked'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={form.status === st ? 'on' : ''}
                aria-pressed={form.status === st}
                onClick={() => setForm((f) => f && { ...f, status: st })}
              >
                {st === 'pending' ? '⏳ Chưa đặt' : '✓ Đã đặt'}
              </button>
            ))}
          </div>
        </div>

        <label>
          Tiêu đề
          <input
            value={form.title}
            onChange={set('title')}
            placeholder={hotel ? 'Khách sạn Colline' : 'VN 1543 · TP.HCM → Liên Khương'}
            autoFocus={!editing}
          />
        </label>
        <div className="row">
          <label>
            {hotel ? 'Nhận phòng' : 'Ngày'}
            <input type="date" value={form.date} onChange={set('date')} />
          </label>
          <label>
            Giờ
            <input type="time" value={form.time} onChange={set('time')} />
          </label>
        </div>
        {hotel && (
          <label>
            Trả phòng
            <input type="date" value={form.endDate} min={form.date} onChange={set('endDate')} />
          </label>
        )}
        <div className="row">
          <MoneyInput label="Giá dự kiến" value={form.planned} onChange={(planned) => setForm((f) => f && { ...f, planned })} />
          <MoneyInput label="Đã trả" value={form.actual} onChange={(actual) => setForm((f) => f && { ...f, actual })} />
        </div>
        <label>
          Mã đặt chỗ
          <input
            className="mono"
            value={form.code}
            onChange={set('code')}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder="K7Q2MX"
          />
        </label>
        <label>
          Ghi chú
          <textarea
            rows={3}
            value={form.notes}
            onChange={set('notes')}
            placeholder={hotel ? 'Đã cọc 50%. Nhận phòng sau 14:00.' : 'Hành lý ký gửi 23kg…'}
          />
        </label>

        <div className="field-group">
          <span className="label">Ảnh vé</span>
          {form.image && (
            <div className="ticket-preview">
              <img src={form.image} alt="Ảnh vé" />
              <button type="button" className="btn small danger" onClick={() => setForm((f) => f && { ...f, image: undefined })}>
                Bỏ ảnh
              </button>
            </div>
          )}
          <div className="row">
            <button type="button" className="btn" disabled={busy} onClick={() => cameraRef.current?.click()}>
              📷 Chụp ảnh
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => pickRef.current?.click()}>
              🖼 Chọn ảnh
            </button>
          </div>
          <span className="muted small">{busy ? 'Đang nén ảnh…' : 'Ảnh được nén nhỏ trước khi lưu để tiết kiệm dung lượng.'}</span>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onImage(e.target.files?.[0])} />
          <input ref={pickRef} type="file" accept="image/*" hidden onChange={(e) => onImage(e.target.files?.[0])} />
        </div>

        {error && <p className="error">{error}</p>}
        <button className="btn primary" type="submit" disabled={busy}>
          Lưu
        </button>
        {editing && (
          <button className="btn danger" type="button" onClick={onDelete}>
            Xoá đặt chỗ
          </button>
        )}
      </form>
    </div>
  );
}
