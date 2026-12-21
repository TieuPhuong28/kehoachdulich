// Muốn làm ngay trong lịch trình: các mục gắn vào một điểm (và món 🍜 Nên ăn của điểm đó),
// hoặc gắn vào cả ngày. Tích ở đây cũng là đánh dấu thành tựu trong tab Muốn làm.
import { useState } from 'react';
import type { Stop, Trip, Wish } from '../data/db';
import { addWish, attachWish, tickStopFood, tickWish, todayISO } from '../data/repo';
import { wishInfo } from './WishList';

type Target = { stopId: string } | { day: number };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Chưa đi mà đã tích: hỏi lại cho chắc, tránh bấm nhầm */
function confirmEarly(trip: Trip, name: string) {
  return todayISO() >= trip.startDate || confirm(`Chuyến đi chưa bắt đầu. Vẫn đánh dấu "${name}" là đã làm?`);
}

function TodoChip({ done, icon, name, onToggle }: { done: boolean; icon: string; name: string; onToggle: () => void }) {
  return (
    <li>
      <button className={`todo${done ? ' done' : ''}`} onClick={onToggle} aria-pressed={done} aria-label={`${done ? 'Bỏ đánh dấu' : 'Đánh dấu đã làm'} ${name}`}>
        <span className="todo-box" aria-hidden>
          {done ? '✓' : ''}
        </span>
        {icon} {name}
      </button>
    </li>
  );
}

/** Dưới một điểm: mục Muốn làm gắn vào điểm + món 🍜 Nên ăn, tích được ngay */
export function StopTodos({ trip, stop, wishes }: { trip: Trip; stop: Stop; wishes: Wish[] }) {
  const attached = wishes.filter((w) => w.stopId === stop.id && w.id !== stop.wishId);
  // Món đã ăn ở điểm này (tích từ tab Muốn làm) cũng tính
  const eatenHere = wishes.filter((w) => w.kind === 'food' && w.done && w.doneStopId === stop.id && w.stopId !== stop.id);
  const foods = (stop.foods ?? []).filter((f) => !attached.some((w) => same(w.name, f)) && !eatenHere.some((w) => same(w.name, f)));
  const eatenListed = eatenHere.filter((w) => (stop.foods ?? []).some((f) => same(f, w.name)));
  if (!attached.length && !foods.length && !eatenListed.length) return null;

  return (
    <ul className="todos">
      {attached.map((w) => (
        <TodoChip
          key={w.id}
          done={w.done}
          icon={wishInfo(w).icon}
          name={w.name}
          onToggle={() => (w.done ? confirm(`Bỏ đánh dấu "${w.name}"?`) && tickWish(w.id, false) : confirmEarly(trip, w.name) && tickWish(w.id, true))}
        />
      ))}
      {eatenListed.map((w) => (
        <TodoChip key={w.id} done icon="🍜" name={w.name} onToggle={() => confirm(`Bỏ đánh dấu "${w.name}"?`) && tickWish(w.id, false)} />
      ))}
      {foods.map((f) => (
        <TodoChip key={f} done={false} icon="🍜" name={f} onToggle={() => confirmEarly(trip, f) && tickStopFood(stop.id, f)} />
      ))}
    </ul>
  );
}

/** Đầu ngày: mục Muốn làm gắn vào cả ngày, chưa gắn với điểm nào */
export function DayTodos({ trip, day, wishes, stops }: { trip: Trip; day: number; wishes: Wish[]; stops: Stop[] }) {
  const [picking, setPicking] = useState(false);
  const list = wishes.filter((w) => w.day === day && !w.stopId);

  return (
    <>
      {list.length > 0 ? (
        <div className="day-todos">
          <div className="row between">
            <b>⭐ Muốn làm trong ngày</b>
            <button className="btn tiny" onClick={() => setPicking(true)}>
              + Thêm
            </button>
          </div>
          <ul className="todos">
            {list.map((w) => (
              <TodoChip
                key={w.id}
                done={w.done}
                icon={wishInfo(w).icon}
                name={w.name}
                onToggle={() => (w.done ? confirm(`Bỏ đánh dấu "${w.name}"?`) && tickWish(w.id, false) : confirmEarly(trip, w.name) && tickWish(w.id, true))}
              />
            ))}
          </ul>
        </div>
      ) : (
        <button className="add-note" onClick={() => setPicking(true)}>
          + Muốn làm trong ngày
        </button>
      )}
      {picking && (
        <WishAttachSheet trip={trip} wishes={wishes} stops={stops} target={{ day }} title={`Muốn làm trong ngày ${day + 1}`} onClose={() => setPicking(false)} />
      )}
    </>
  );
}

/**
 * Chọn mục Muốn làm để gắn vào một điểm hoặc một ngày. Mục điểm đến đã thành điểm trong lịch trình
 * thì không hiện (tích bằng "Đã tới"). Gõ tên món mới để thêm luôn.
 */
export function WishAttachSheet({
  trip,
  wishes,
  stops,
  target,
  title,
  onClose,
}: {
  trip: Trip;
  wishes: Wish[];
  stops: Stop[];
  target: Target;
  title: string;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState('');
  const isHere = (w: Wish) => ('stopId' in target ? w.stopId === target.stopId : w.day === target.day && !w.stopId);
  const asStop = new Set(stops.map((s) => s.wishId).filter(Boolean));
  const list = wishes.filter((w) => !asStop.has(w.id) && (!w.done || isHere(w)));
  const whereOf = (w: Wish) => {
    const s = w.stopId ? stops.find((x) => x.id === w.stopId) : undefined;
    if (s) return `Ngày ${s.day + 1} · ${s.name}`;
    if (w.day !== undefined) return `Ngày ${w.day + 1}`;
  };

  async function addNew(e: React.FormEvent) {
    e.preventDefault();
    const name = draft.trim();
    if (!name) return;
    await addWish(trip.id, { kind: 'food', name, ...('stopId' in target ? { stopId: target.stopId } : { day: target.day }) });
    setDraft('');
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="bottom-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        <b>{title}</b>
        <span className="muted small">Chọn trong Muốn làm. Gắn vào đây rồi thì tích ngay trong lịch trình khi làm xong.</span>
        {list.length === 0 ? (
          <p className="muted small">Tab Muốn làm chưa có mục nào để gắn (điểm đến có vị trí thì dùng "+ Xếp" để thành điểm trong lịch trình).</p>
        ) : (
          <ul className="attach-list">
            {list.map((w) => {
              const here = isHere(w);
              const where = !here && whereOf(w);
              return (
                <li key={w.id}>
                  <button className={here ? 'on' : ''} onClick={() => attachWish(w.id, here ? null : target)} aria-pressed={here}>
                    <span className="todo-box" aria-hidden>
                      {here ? '✓' : ''}
                    </span>
                    <span className="grow">
                      {wishInfo(w).icon} {w.name}
                      {where && <span className="muted small block">Đang gắn: {where}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <form className="inline" onSubmit={addNew}>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Món mới, ví dụ Bánh căn" enterKeyHint="done" />
          <button className="btn small" type="submit" disabled={!draft.trim()}>
            + Thêm món
          </button>
        </form>
        <button className="btn primary" onClick={onClose}>
          Xong
        </button>
      </div>
    </div>
  );
}
