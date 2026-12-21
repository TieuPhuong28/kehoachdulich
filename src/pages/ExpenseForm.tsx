import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import MoneyInput from '../components/MoneyInput';
import type { ExpenseCategory } from '../data/db';
import { dayCount, dayLabel, deleteExpense, saveExpense, useExpense, useStops, useTrip } from '../data/repo';
import { CATEGORIES, categoryOf } from '../lib/money';
import { NotFound } from './TripForm';

interface FormState {
  category: ExpenseCategory;
  title: string;
  planned?: number;
  actual?: number;
  /** '' = chung cả chuyến */
  day: string;
  stopId: string;
  notes: string;
  /** Ai trả ('' = chưa ghi) */
  paidBy: string;
}

export default function ExpenseForm() {
  const { id: tripId, expenseId } = useParams();
  const editing = !!expenseId && expenseId !== 'new';
  const [params] = useSearchParams();
  const mode = params.get('mode') === 'spend' ? 'spend' : 'plan';
  const trip = useTrip(tripId);
  const stops = useStops(tripId);
  const expense = useExpense(editing ? expenseId : undefined);
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>();
  const [error, setError] = useState<string>();
  // Khoá nút Lưu trong lúc đang lưu, tránh bấm hai lần ra hai khoản giống nhau
  const [saving, setSaving] = useState(false);
  // State chưa kịp đổi nếu hai lần bấm đến cùng lúc, nên giữ thêm một cờ đổi ngay
  const savingRef = useRef(false);

  useEffect(() => {
    if (form || !trip) return;
    if (editing) {
      if (!expense) return;
      setForm({
        category: expense.category,
        title: expense.title,
        planned: expense.planned,
        actual: expense.actual,
        day: expense.day === undefined ? '' : String(expense.day),
        stopId: expense.stopId ?? '',
        notes: expense.notes ?? '',
        paidBy: expense.paidBy ?? '',
      });
    } else {
      const stopId = params.get('stop') ?? '';
      // ?cat=lodging… từ nút điền nhanh ở tab Chi phí
      const cat = CATEGORIES.find((c) => c.id === params.get('cat'))?.id;
      setForm({ category: cat ?? (stopId ? 'ticket' : 'food'), title: '', day: params.get('day') ?? '', stopId, notes: '', paidBy: '' });
    }
  }, [form, trip, expense, editing, params]);

  if (trip === undefined || stops === undefined || (editing && expense === undefined)) return null;
  if (!trip || (editing && !expense)) return <NotFound />;
  if (!form) return null;
  // Tiền của đặt chỗ thì sửa trong đặt chỗ
  if (editing && expense?.bookingId) return <Navigate to={`/trip/${trip.id}/booking/${expense.bookingId}`} replace />;

  const days = dayCount(trip.startDate, trip.endDate);
  // Quay lại chỗ vừa mở form (tab Chi phí hoặc lịch trình); mở thẳng link thì về tab Chi phí
  const back = () =>
    (window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(`/trip/${trip.id}?tab=money`, { replace: true });
  const dayStops = form.day === '' ? [] : stops.filter((s) => s.day === Number(form.day));
  const cat = categoryOf(form.category);
  const patch = (p: Partial<FormState>) => setForm((f) => f && { ...f, ...p });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form || !trip) return;
    if (form.planned === undefined && form.actual === undefined) {
      return setError('Hãy nhập số tiền dự kiến hoặc số tiền đã chi.');
    }
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await saveExpense(
        trip.id,
        {
          category: form.category,
          title: form.title.trim() || categoryOf(form.category).label,
          planned: form.planned,
          actual: form.actual,
          day: form.day === '' ? undefined : Number(form.day),
          stopId: form.stopId || undefined,
          notes: form.notes.trim() || undefined,
          paidBy: form.paidBy && trip.members?.includes(form.paidBy) ? form.paidBy : undefined,
        },
        editing ? expenseId : undefined,
      );
      back();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!editing || !confirm(`Xoá khoản "${form?.title}"?`)) return;
    await deleteExpense(expenseId);
    back();
  }

  const plannedField = (
    <MoneyInput
      key="p"
      label="Dự kiến (kế hoạch)"
      value={form.planned}
      onChange={(planned) => patch({ planned })}
      autoFocus={!editing && mode === 'plan'}
    />
  );
  const actualField = (
    <MoneyInput
      key="a"
      label="Đã chi (thực tế)"
      value={form.actual}
      onChange={(actual) => patch({ actual })}
      autoFocus={editing ? params.get('focus') === 'actual' : mode === 'spend'}
      hint={mode === 'plan' && !editing ? 'Để trống nếu chưa trả' : undefined}
    />
  );

  return (
    <div className="page">
      <form className="form" onSubmit={onSubmit}>
        <header className="topbar form-bar">
          <button type="button" className="btn ghost" onClick={back}>
            Huỷ
          </button>
          <h1>{editing ? 'Sửa khoản tiền' : mode === 'spend' ? 'Vừa chi' : 'Khoản dự kiến'}</h1>
          <button type="submit" className="btn ghost strong" disabled={saving}>
            Lưu
          </button>
        </header>

        {/* Ghi tiền đã chi thì ô "Đã chi" lên đầu */}
        {mode === 'spend' && !editing ? [actualField, plannedField] : [plannedField, actualField]}

        <div className="field-group">
          <span className="label">Loại</span>
          <div className="cat-grid">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={form.category === c.id ? 'on' : ''}
                aria-pressed={form.category === c.id}
                onClick={() => patch({ category: c.id })}
              >
                <span>{c.icon}</span>
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <label>
          Tên khoản (không bắt buộc)
          <input value={form.title} onChange={(e) => patch({ title: e.target.value })} placeholder={cat.hint} />
        </label>

        <div className="row">
          <label>
            Ngày
            <select value={form.day} onChange={(e) => patch({ day: e.target.value, stopId: '' })}>
              <option value="">Chung cả chuyến</option>
              {Array.from({ length: days }, (_, d) => (
                <option key={d} value={d}>
                  Ngày {d + 1} · {dayLabel(trip.startDate, d)}
                </option>
              ))}
            </select>
          </label>
          {dayStops.length > 0 && (
            <label>
              Ở đâu
              <select value={form.stopId} onChange={(e) => patch({ stopId: e.target.value })}>
                <option value="">Không chọn</option>
                {dayStops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {!!trip.members?.length && (
          <div className="field-group">
            <span className="label">Ai trả</span>
            <div className="chips">
              {trip.members.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`chip-toggle${form.paidBy === m ? ' on' : ''}`}
                  aria-pressed={form.paidBy === m}
                  onClick={() => patch({ paidBy: form.paidBy === m ? '' : m })}
                >
                  {m}
                </button>
              ))}
            </div>
            <span className="muted small">Để tab Chi phí tính ai nợ ai. Chỉ tính tiền đã chi.</span>
          </div>
        )}

        <label>
          Ghi chú
          <textarea rows={2} value={form.notes} onChange={(e) => patch({ notes: e.target.value })} placeholder={trip.members?.length ? 'Chia thế nào…' : 'Ai trả, chia thế nào…'} />
        </label>

        {error && <p className="error">{error}</p>}
        <button className="btn primary" type="submit" disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu'}
        </button>
        {editing && (
          <button className="btn danger" type="button" onClick={onDelete}>
            Xoá khoản này
          </button>
        )}
        {!editing && (
          <p className="muted small">
            Vé xe, phòng đã có trong <Link to={`/trip/${trip.id}?tab=prepare`}>Đặt chỗ</Link>? Nhập tiền ngay trong đặt chỗ đó.
          </p>
        )}
      </form>
    </div>
  );
}
