import { useEffect, useRef, useState, type FormEvent } from 'react';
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
import { COVERS, coverOf, coverStyle } from '../lib/covers';
import { compressImage } from '../lib/image';
import PlaceField from '../components/PlaceField';
import MoneyInput from '../components/MoneyInput';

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
    people: undefined,
    budget: undefined,
    coverPhoto: undefined,
    members: undefined,
  });
  const [error, setError] = useState<string>();
  // Khoá nút Lưu trong lúc đang lưu, tránh bấm hai lần ra hai chuyến giống nhau
  const [saving, setSaving] = useState(false);
  // State chưa kịp đổi nếu hai lần bấm đến cùng lúc, nên giữ thêm một cờ đổi ngay
  const savingRef = useRef(false);

  useEffect(() => {
    if (trip) {
      const { name, destination, startDate, endDate, notes, cover, place, people, budget, coverPhoto, members } = trip;
      setForm({ name, destination, startDate, endDate, notes, cover, place, people, budget, coverPhoto, members });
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
    const input = { ...form, name, destination: form.destination.trim(), members: cleanMembers(form.members, form.people ?? 1) };
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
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
    } finally {
      savingRef.current = false;
      setSaving(false);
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
          <span className="label">Số người đi</span>
          <div className="stepper">
            <button
              type="button"
              className="btn"
              aria-label="Bớt một người"
              disabled={(form.people ?? 1) <= 1}
              onClick={() => setForm((f) => ({ ...f, people: Math.max(1, (f.people ?? 1) - 1) }))}
            >
              −
            </button>
            <b aria-live="polite">{form.people ?? 1} người</b>
            <button
              type="button"
              className="btn"
              aria-label="Thêm một người"
              disabled={(form.people ?? 1) >= 50}
              onClick={() => setForm((f) => ({ ...f, people: Math.min(50, (f.people ?? 1) + 1) }))}
            >
              +
            </button>
          </div>
          <span className="muted small">Để tính tiền mỗi người.</span>
          {(form.people ?? 1) >= 2 && (
            <details className="members" open={!!form.members?.some((m) => m.trim())}>
              <summary>👥 Ghi tên từng người để chia tiền (không bắt buộc)</summary>
              <div className="members-list">
                {Array.from({ length: form.people ?? 1 }, (_, i) => (
                  <input
                    key={i}
                    value={form.members?.[i] ?? ''}
                    placeholder={`Người ${i + 1}`}
                    aria-label={`Tên người ${i + 1}`}
                    onChange={(e) =>
                      setForm((f) => {
                        const list = Array.from({ length: f.people ?? 1 }, (_, j) => f.members?.[j] ?? '');
                        list[i] = e.target.value;
                        return { ...f, members: list };
                      })
                    }
                  />
                ))}
              </div>
              <span className="muted small">Có tên thì mỗi khoản chi ghi được ai trả, tab Chi phí tính ai nợ ai.</span>
            </details>
          )}
        </div>
        <MoneyInput
          label="Ngân sách cả chuyến (không bắt buộc)"
          value={form.budget}
          onChange={(budget) => setForm((f) => ({ ...f, budget: budget || undefined }))}
          hint="Số tiền định tiêu tối đa. App so với các khoản dự kiến và tiền đã chi."
        />
        <div className="field-group">
          <span className="label">Ảnh bìa</span>
          <CoverPhoto
            photo={form.coverPhoto}
            preview={coverOf({ id: id ?? 'new', cover: form.cover, coverPhoto: form.coverPhoto })}
            title={form.name}
            onChange={(coverPhoto) => setForm((f) => ({ ...f, coverPhoto }))}
          />
          {form.coverPhoto && <span className="muted small">Hoặc bỏ ảnh để dùng bìa màu bên dưới:</span>}
          <div className="covers">
            {COVERS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`cover${form.cover === c.id && !form.coverPhoto ? ' on' : ''}`}
                style={coverStyle(c)}
                title={c.label}
                aria-label={c.label}
                aria-pressed={form.cover === c.id && !form.coverPhoto}
                onClick={() => setForm((f) => ({ ...f, cover: f.cover === c.id ? undefined : c.id, coverPhoto: undefined }))}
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
        <button className="btn primary" type="submit" disabled={saving}>
          {saving ? 'Đang lưu…' : editing ? 'Lưu' : 'Tạo chuyến đi'}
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

/** Ảnh bìa từ thư viện ảnh: nén còn cạnh dài 1000px rồi lưu vào máy cùng chuyến đi */
function CoverPhoto({
  photo,
  preview,
  title,
  onChange,
}: {
  photo?: string;
  preview: ReturnType<typeof coverOf>;
  title: string;
  onChange: (photo: string | undefined) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(undefined);
    try {
      onChange(await compressImage(file, 1000, 0.72));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cover-photo">
      {photo && (
        <div className="cover-preview" style={coverStyle(preview)}>
          <b>{title || 'Chuyến đi'}</b>
        </div>
      )}
      <div className="row">
        <label className="btn photo-btn">
          {busy ? 'Đang xử lý ảnh…' : photo ? '📷 Đổi ảnh' : '📷 Chọn ảnh từ máy'}
          <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = '';
          }} />
        </label>
        {photo && (
          <button type="button" className="btn" onClick={() => onChange(undefined)}>
            Bỏ ảnh
          </button>
        )}
      </div>
      {error && <p className="error small">{error}</p>}
    </div>
  );
}

/** Tên người đi: bỏ khoảng trắng, ô trống thành "Người N", tên trùng thêm số. Không ghi tên nào thì bỏ */
function cleanMembers(list: string[] | undefined, people: number): string[] | undefined {
  if (people < 2 || !list?.some((m) => m.trim())) return undefined;
  const seen = new Set<string>();
  return Array.from({ length: people }, (_, i) => {
    let n = list[i]?.trim() || `Người ${i + 1}`;
    for (let k = 2; seen.has(n.toLowerCase()); k++) n = `${list[i]?.trim() || 'Người'} ${k}`;
    seen.add(n.toLowerCase());
    return n;
  });
}
