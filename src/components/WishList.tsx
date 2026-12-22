import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Stop, Trip, Wish, WishKind } from '../data/db';
import {
  attachWish,
  completeWish,
  dayCount,
  dateOfDay,
  scheduleWish,
  todayISO,
  uncompleteWish,
  weekdayDate,
  wishStats,
} from '../data/repo';
import { useScrollLock } from '../lib/useScrollLock';

export const KIND_INFO: Record<WishKind, { icon: string; label: string; done: string }> = {
  place: { icon: '📍', label: 'Điểm đến', done: 'Đã tới' },
  food: { icon: '🍜', label: 'Đồ ăn', done: 'Đã ăn' },
};
/** Điểm đến là chỗ chụp ảnh */
export const PHOTO_INFO = { icon: '📸', label: 'Chỗ chụp ảnh', done: 'Đã chụp' };
/** Biểu tượng, nhãn của một mục: điểm đến 📸 dùng PHOTO_INFO */
export const wishInfo = (w: Pick<Wish, 'kind' | 'photo'>) => (w.kind === 'place' && w.photo ? PHOTO_INFO : KIND_INFO[w.kind]);
const FILTERS: (WishKind | 'all')[] = ['all', 'place', 'food'];

/** Thanh thành tựu "🏆 5 / 14" */
export function Trophy({ wishes, compact = false }: { wishes: Wish[]; compact?: boolean }) {
  const s = wishStats(wishes);
  const left = (k: WishKind) => wishes.filter((w) => w.kind === k && !w.done).length;
  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
  return (
    <div className="trophy">
      <span className="trophy-icon">🏆</span>
      <div className="grow">
        <b>
          {s.done} / {s.total} thành tựu{compact && ` · ${pct}%`}
        </b>
        {!compact && (
          <span className="small">
            {s.done === s.total
              ? 'Đã làm được tất cả!'
              : `Còn ${[
                  left('place') && `${left('place')} điểm đến`,
                  left('food') && `${left('food')} món ăn`,
                ]
                  .filter(Boolean)
                  .join(', ')}`}
          </span>
        )}
        <div className="bar">
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  );
}

export default function WishList({ trip, wishes, stops }: { trip: Trip; wishes: Wish[]; stops: Stop[] }) {
  const [filter, setFilter] = useState<WishKind | 'all'>('all');
  const [achieving, setAchieving] = useState<Wish>();
  const days = dayCount(trip.startDate, trip.endDate);
  const shown = wishes.filter((w) => filter === 'all' || w.kind === filter);
  // Chưa làm lên trước, đã làm xuống dưới
  shown.sort((a, b) => Number(a.done) - Number(b.done) || a.order - b.order);
  const stopOf = (w: Wish) => stops.find((s) => s.wishId === w.id);
  /** Ngày đã gắn (mục gắn vào một điểm hoặc cả ngày) */
  const plannedDay = (w: Wish) => stops.find((s) => s.id === w.stopId)?.day ?? w.day;

  function toggle(w: Wish) {
    if (!w.done) {
      // Chưa đi mà đã đánh dấu: hỏi lại cho chắc, tránh bấm nhầm
      if (todayISO() < trip.startDate && !confirm(`Chuyến đi chưa bắt đầu. Vẫn đánh dấu "${w.name}" là đã làm?`)) return;
      return setAchieving(w);
    }
    if (confirm(`Bỏ đánh dấu "${w.name}"?`)) uncompleteWish(w.id);
  }

  return (
    <div className="tab-body">
      {wishes.length > 0 && <Trophy wishes={wishes} />}

      {wishes.length > 0 && (
        <div className="filters" role="tablist">
          {FILTERS.map((f) => (
            <button key={f} role="tab" aria-selected={f === filter} className={f === filter ? 'on' : ''} onClick={() => setFilter(f)}>
              {f === 'all' ? 'Tất cả' : `${KIND_INFO[f].icon} ${KIND_INFO[f].label}`}
            </button>
          ))}
        </div>
      )}

      {wishes.length === 0 ? (
        <div className="empty">
          <p>Chưa có điều gì muốn làm.</p>
          <p className="muted">Thêm điểm muốn tới, chỗ muốn chụp ảnh 📸, món muốn ăn. Làm được thì đánh dấu thành tựu 🏆.</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="empty muted">Chưa có mục nào loại này.</p>
      ) : (
        <ul className="card wishes">
          {shown.map((w) => {
            const info = wishInfo(w);
            const stop = stopOf(w);
            const doneStop = stops.find((s) => s.id === w.doneStopId);
            return (
              <li key={w.id} className={w.done ? 'done' : ''}>
                <button
                  className={`circle${w.done ? ' on' : ''}`}
                  onClick={() => toggle(w)}
                  aria-label={w.done ? `Bỏ đánh dấu ${w.name}` : `Đánh dấu ${w.name}`}
                  aria-pressed={w.done}
                >
                  {w.done ? '✓' : ''}
                </button>
                <Link to={`/trip/${trip.id}/wish/${w.id}`} className="wish-text">
                  <b>{w.name}</b>
                  <span className="meta">
                    {info.icon}{' '}
                    {w.done
                      ? [
                          info.done,
                          w.doneAt && weekdayDate(w.doneAt),
                          w.kind === 'food' && doneStop?.name,
                          w.doneNote && `"${w.doneNote}"`,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : [info.label, w.kind === 'food' ? w.where : !stop && plannedDay(w) === undefined && 'chưa xếp ngày'].filter(Boolean).join(' · ')}
                  </span>
                </Link>
                {(w.kind === 'food' || (!stop && w.lat === undefined && plannedDay(w) !== undefined)) && !w.done ? (
                  plannedDay(w) !== undefined ? (
                    <span className="pill">Ngày {plannedDay(w)! + 1}</span>
                  ) : (
                    <select
                      className="pill action pill-select"
                      value=""
                      aria-label={`Định ${w.name} vào ngày`}
                      onChange={(e) => e.target.value !== '' && attachWish(w.id, { day: Number(e.target.value) })}
                    >
                      <option value="">+ Xếp</option>
                      {Array.from({ length: days }, (_, d) => (
                        <option key={d} value={d}>
                          Ngày {d + 1}
                        </option>
                      ))}
                    </select>
                  )
                ) : w.kind !== 'food' &&
                  (stop ? (
                    <span className="pill">Ngày {stop.day + 1}</span>
                  ) : w.lat === undefined ? (
                    <Link className="pill action" to={`/trip/${trip.id}/wish/${w.id}`}>
                      + Vị trí
                    </Link>
                  ) : (
                    <select
                      className="pill action pill-select"
                      value=""
                      aria-label={`Xếp ${w.name} vào ngày`}
                      onChange={(e) => e.target.value !== '' && scheduleWish(w.id, Number(e.target.value))}
                    >
                      <option value="">+ Xếp</option>
                      {Array.from({ length: days }, (_, d) => (
                        <option key={d} value={d}>
                          Ngày {d + 1}
                        </option>
                      ))}
                    </select>
                  ))}
              </li>
            );
          })}
        </ul>
      )}

      <div className="actions">
        <Link to={`/trip/${trip.id}/wish/new`} className="btn primary grow">
          + Thêm điều muốn làm
        </Link>
        <Link to={`/trip/${trip.id}/ai-ideas`} className="btn ai">
          ✨ Gợi ý
        </Link>
      </div>
      {wishes.some((w) => !w.done && w.lat !== undefined && !stopOf(w)) && (
        <Link to={`/trip/${trip.id}/ai-arrange`} className="btn ai arrange-btn">
          ✨ AI xếp ngày theo các điểm gần nhau
        </Link>
      )}

      {achieving && (
        <AchievementSheet
          trip={trip}
          wish={achieving}
          stops={stops}
          number={wishStats(wishes).done + 1}
          total={wishes.length}
          onClose={() => setAchieving(undefined)}
        />
      )}
    </div>
  );
}

/** Bảng chúc mừng khi đánh dấu thành tựu */
function AchievementSheet({
  trip,
  wish,
  stops,
  number,
  total,
  onClose,
}: {
  trip: Trip;
  wish: Wish;
  stops: Stop[];
  number: number;
  total: number;
  onClose: () => void;
}) {
  const t = todayISO();
  const inTrip = t >= trip.startDate && t <= trip.endDate;
  const linked = stops.find((s) => s.wishId === wish.id) ?? stops.find((s) => s.id === wish.stopId);
  const plannedDay = linked?.day ?? wish.day;
  const [doneAt, setDoneAt] = useState(inTrip ? t : plannedDay !== undefined ? dateOfDay(trip.startDate, plannedDay) : t);
  const [stopId, setStopId] = useState(linked?.id ?? '');
  const [note, setNote] = useState('');
  const info = wishInfo(wish);
  useScrollLock();

  async function save() {
    await completeWish(wish.id, { doneAt, doneNote: note.trim() || undefined, doneStopId: stopId || undefined });
    onClose();
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="bottom-sheet" role="dialog" aria-label="Đánh dấu thành tựu" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <div className="celebrate">🎉</div>
        <b className="center big">
          {info.done} {wish.kind === 'food' ? wish.name.charAt(0).toLowerCase() + wish.name.slice(1) : wish.name}!
        </b>
        <span className="muted small center">
          Thành tựu {number} / {total}
        </span>
        <div className="row">
          <label>
            Ngày
            <input type="date" value={doneAt} onChange={(e) => setDoneAt(e.target.value)} />
          </label>
          <label>
            Ở đâu
            <select value={stopId} onChange={(e) => setStopId(e.target.value)}>
              <option value="">Không chọn</option>
              {stops.map((s) => (
                <option key={s.id} value={s.id}>
                  N{s.day + 1} · {s.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Cảm nhận (không bắt buộc)
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Một câu để nhớ…" />
        </label>
        <div className="row">
          <button className="btn" onClick={onClose}>
            Huỷ
          </button>
          <button className="btn primary" onClick={save}>
            Lưu thành tựu
          </button>
        </div>
      </div>
    </div>
  );
}
