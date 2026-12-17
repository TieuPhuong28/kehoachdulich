import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  copyUndoneWishes,
  createTrip,
  dayCount,
  deleteTrip,
  todayISO,
  updateTrip,
  useTrip,
  useWishes,
  type TripInput,
} from '../data/repo';
import { COVERS, coverStyle } from '../lib/covers';
import PlaceField from '../components/PlaceField';

export default function TripForm() {
  const { id } = useParams();
  const editing = !!id;
  const trip = useTrip(id);
  const navigate = useNavigate();
  // Từ màn Tổng kết: chép các mục chưa làm được sang chuyến mới
  const [params] = useSearchParams();
  const copyFrom = editing ? undefined : (params.get('copyFrom') ?? undefined);
  const source = useTrip(copyFrom);
  const sourceWishes = useWishes(copyFrom);
  const toCopy = (sourceWishes ?? []).filter((w) => !w.done).length;

  const [form, setForm] = useState<TripInput>({
    name: '',
    destination: '',
    startDate: todayISO(),
    endDate: todayISO(),
    notes: '',
    cover: undefined,
    place: undefined,
  });
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (trip) {
      const { name, destination, startDate, endDate, notes, cover, place } = trip;
      setForm({ name, destination, startDate, endDate, notes, cover, place });
    }
  }, [trip]);

  useEffect(() => {
    if (source) setForm((f) => (f.destination ? f : { ...f, destination: source.destination, cover: source.cover }));
  }, [source]);

  const set = (key: keyof TripInput) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return setError('Hãy đặt tên cho chuyến đi.');
    if (form.endDate < form.startDate) return setError('Ngày về phải sau hoặc bằng ngày đi.');
    if (dayCount(form.startDate, form.endDate) > 60) return setError('Chuyến đi dài tối đa 60 ngày.');
    const input = { ...form, name, destination: form.destination.trim() };
    if (editing) {
      await updateTrip(id, input);
      navigate(`/trip/${id}`, { replace: true });
    } else {
      const newId = await createTrip(input);
      if (copyFrom && toCopy) {
        await copyUndoneWishes(copyFrom, newId);
        navigate(`/trip/${newId}?tab=wish`, { replace: true });
      } else navigate(`/trip/${newId}`, { replace: true });
    }
  }

  async function onDelete() {
    if (!id || !confirm(`Xoá chuyến đi "${form.name}"? Không thể hoàn tác.`)) return;
    await deleteTrip(id);
    navigate('/', { replace: true });
  }

  if (editing && trip === undefined) return null;
  if (editing && !trip) return <NotFound />;

  return (
    <div className="page">
      <header className="topbar">
        <Link to={editing ? `/trip/${id}` : '/'} className="back">
          ‹ Quay lại
        </Link>
        <h1>{editing ? 'Sửa chuyến đi' : 'Chuyến đi mới'}</h1>
      </header>

      {source && toCopy > 0 && (
        <p className="notice info">
          Sẽ chép {toCopy} điều chưa làm được từ "{source.name}" vào phần Muốn làm của chuyến mới.
        </p>
      )}
      <form className="form" onSubmit={onSubmit}>
        <label>
          Tên chuyến đi
          <input value={form.name} onChange={set('name')} placeholder="Đà Lạt cuối năm" autoFocus={!editing} />
        </label>
        <PlaceField
          value={form.place}
          onChange={(place, region) =>
            setForm((f) => ({ ...f, place, destination: f.destination.trim() || !region ? f.destination : region }))
          }
        />
        <label>
          Điểm đến (tên vùng)
          <input value={form.destination} onChange={set('destination')} placeholder="Đà Lạt, Lâm Đồng" />
        </label>
        <div className="row">
          <label>
            Ngày đi
            <input type="date" value={form.startDate} onChange={set('startDate')} required />
          </label>
          <label>
            Ngày về
            <input type="date" value={form.endDate} min={form.startDate} onChange={set('endDate')} required />
          </label>
        </div>
        <div className="field-group">
          <span className="label">Ảnh bìa</span>
          <div className="covers">
            {COVERS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`cover${form.cover === c.id ? ' on' : ''}`}
                style={coverStyle(c)}
                title={c.label}
                aria-label={c.label}
                aria-pressed={form.cover === c.id}
                onClick={() => setForm((f) => ({ ...f, cover: f.cover === c.id ? undefined : c.id }))}
              >
                {c.emoji}
              </button>
            ))}
          </div>
        </div>
        <label>
          Ghi chú
          <textarea value={form.notes} onChange={set('notes')} rows={3} />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary" type="submit">
          {editing ? 'Lưu' : 'Tạo chuyến đi'}
        </button>
        {editing && (
          <button className="btn danger" type="button" onClick={onDelete}>
            Xoá chuyến đi
          </button>
        )}
      </form>
    </div>
  );
}

export function NotFound() {
  return (
    <div className="page">
      <div className="empty">
        <p>Không tìm thấy chuyến đi.</p>
        <Link to="/" className="btn">
          Về danh sách
        </Link>
      </div>
    </div>
  );
}
