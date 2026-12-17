import { useState, type FormEvent } from 'react';
import type { PackingItem } from '../data/db';
import { addPackingItems, deletePackingItem, setPacked, usePacking } from '../data/repo';
import { GROUPS, TEMPLATES } from '../lib/packing';

export default function PackingList({ tripId }: { tripId: string }) {
  const items = usePacking(tripId);
  const [name, setName] = useState('');
  const [group, setGroup] = useState<string>(GROUPS[0]);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState<string>();

  if (items === undefined) return null;

  const done = items.filter((i) => i.packed).length;
  // Gom theo nhóm, giữ thứ tự nhóm như GROUPS; nhóm lạ (từ file nhập) xếp sau.
  const groups = new Map<string, PackingItem[]>();
  for (const g of GROUPS) groups.set(g, []);
  for (const item of items) {
    const g = item.group || 'Khác';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(item);
  }

  function flash(text: string) {
    setMessage(text);
    setTimeout(() => setMessage(undefined), 2500);
  }

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const added = await addPackingItems(tripId, [{ name, group }]);
    if (!added) flash(`"${name.trim()}" đã có trong danh sách.`);
    setName('');
  }

  async function addTemplate(id: string) {
    const t = TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    const added = await addPackingItems(tripId, t.items);
    flash(added ? `Đã thêm ${added} món từ mẫu "${t.label}".` : `Các món trong mẫu "${t.label}" đã có đủ.`);
  }

  return (
    <div className="tab-body packing">
      {items.length > 0 && (
        <div className="progress-wrap">
          <div className="row between">
            <span className="small">
              <b>
                {done}/{items.length}
              </b>{' '}
              món đã chuẩn bị
            </span>
            <button className="btn small ghost" onClick={() => setEditing((v) => !v)}>
              {editing ? 'Xong' : 'Sửa'}
            </button>
          </div>
          <div className="progress" role="progressbar" aria-valuenow={done} aria-valuemax={items.length}>
            <i style={{ width: `${(done / items.length) * 100}%` }} />
          </div>
        </div>
      )}

      <form className="add-item" onSubmit={onAdd}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Thêm món…" enterKeyHint="done" />
        <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Nhóm">
          {GROUPS.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <button className="btn primary" type="submit">
          Thêm
        </button>
      </form>

      {message && <div className="notice info">{message}</div>}

      {items.length > 0 && (
        <div className="card checklist">
          {[...groups].map(
            ([g, list]) =>
              list.length > 0 && (
                <section key={g}>
                  <h3 className="group-title">{g}</h3>
                  <ul>
                    {list.map((item) => (
                      <li key={item.id} className={item.packed ? 'done' : ''}>
                        <label>
                          <input
                            type="checkbox"
                            checked={item.packed}
                            onChange={(e) => setPacked(item.id, e.target.checked)}
                          />
                          <span>{item.name}</span>
                        </label>
                        {editing && (
                          <button
                            className="btn small ghost danger"
                            aria-label={`Xoá ${item.name}`}
                            onClick={() => deletePackingItem(item.id)}
                          >
                            Xoá
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ),
          )}
        </div>
      )}

      <div className="templates-box">
        <span className="muted small">{items.length ? 'Thêm nhanh từ mẫu:' : 'Chưa có món nào. Bắt đầu nhanh từ mẫu:'}</span>
        <div className="templates">
          {TEMPLATES.map((t) => (
            <button key={t.id} className="template" onClick={() => addTemplate(t.id)}>
              + {t.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
