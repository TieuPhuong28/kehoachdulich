// Sao lưu / khôi phục / gửi chuyến đi bằng file JSON.
import { normalizeBooking, normalizeWish, type Booking, type Expense, type PackingItem, type Stop, type Trip, type Wish } from '../data/db';
import { newId } from '../data/repo';
import { auth, firestore } from './firebase';
import { doc, writeBatch } from 'firebase/firestore';
import { SUBS, rowsOf, whenLoaded, type Sub } from '../data/store';

const FORMAT = 'du-lich-backup';
/** 2: thêm Muốn làm (wishes). 3: thêm Chi phí (expenses). File bản cũ vẫn nhập được. */
const VERSION = 3;

interface BackupFile {
  format: typeof FORMAT;
  version: number;
  exportedAt: string;
  trips: Trip[];
  stops: Stop[];
  bookings: Booking[];
  packingItems: PackingItem[];
  wishes?: Wish[];
  expenses?: Expense[];
}

async function collect(tripIds?: string[]): Promise<BackupFile> {
  const s = await whenLoaded(tripIds);
  const trips = tripIds ? tripIds.map((id) => s.trips?.get(id)).filter((t): t is Trip => !!t) : [...(s.trips?.values() ?? [])];
  // Không xuất thông tin tài khoản (ai được vào chuyến): người nhận file là chủ của bản nhập
  const plain = trips.map(({ ownerId: _o, memberIds: _m, roles: _r, ...t }) => t as Trip);
  const all = <K extends Sub>(sub: K) => trips.flatMap((t) => rowsOf(s, t.id, sub) ?? []);
  return {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    trips: plain,
    stops: all('stops'),
    bookings: all('bookings'),
    packingItems: all('packingItems'),
    wishes: all('wishes'),
    expenses: all('expenses'),
  };
}

export function slug(s: string) {
  return (
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() || 'chuyen-di'
  );
}

/** Xuất file. Trên iPhone/iPad mở bảng Chia sẻ (AirDrop, Zalo, Lưu vào Tệp). */
export async function exportData(tripId?: string) {
  const data = await collect(tripId ? [tripId] : undefined);
  const today = new Date().toISOString().slice(0, 10);
  const filename = tripId ? `${slug(data.trips[0]?.name ?? '')}-${today}.json` : `du-lich-sao-luu-${today}.json`;
  const file = new File([JSON.stringify(data, null, 1)], filename, { type: 'application/json' });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      markBackedUp(tripId);
      return;
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return; // người dùng huỷ
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  markBackedUp(tripId);
}

function markBackedUp(tripId?: string) {
  if (!tripId) localStorage.setItem('lastBackupAt', String(Date.now()));
}

export function lastBackupAt(): number | undefined {
  const v = Number(localStorage.getItem('lastBackupAt'));
  return v > 0 ? v : undefined;
}

export interface ImportResult {
  added: number;
  replaced: number;
  copied: number;
}

/**
 * Nhập file. Với chuyến đi đã có trong tài khoản, gọi `onConflict` để hỏi:
 * 'replace' = ghi đè, 'copy' = giữ cả hai (bản nhập thành chuyến đi mới).
 */
export async function importData(
  file: File,
  onConflict: (trip: Trip) => 'replace' | 'copy',
): Promise<ImportResult> {
  let data: BackupFile;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('File không đúng định dạng.');
  }
  if (data?.format !== FORMAT || !Array.isArray(data.trips)) {
    throw new Error('Đây không phải file của app Du lịch.');
  }
  if (data.version > VERSION) {
    throw new Error('File được tạo từ phiên bản mới hơn. Hãy cập nhật app trước.');
  }

  const result: ImportResult = { added: 0, replaced: 0, copied: 0 };

  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Chưa đăng nhập.');
  const mine = await whenLoaded();

  for (const trip of data.trips) {
    const existing = mine.trips?.get(trip.id);
    const choice = existing ? onConflict(existing) : 'replace';
    // Chuyến chưa có trong tài khoản: luôn dùng id mới, vì id cũ có thể là chuyến của người khác
    const tripId = existing && choice === 'replace' ? trip.id : newId();
    // Đổi id mới thì nhớ lại để nối lại liên kết điểm ↔ mục Muốn làm, chi phí ↔ đặt chỗ
    const idMap = new Map<string, string>();
    const own = <T extends { tripId: string; id: string }>(rows: T[] = []) =>
      rows
        .filter((r) => r.tripId === trip.id)
        .map((r) => {
          if (tripId === trip.id) return r;
          const id = newId();
          idMap.set(r.id, id);
          return { ...r, id, tripId };
        });
    const relink = (id?: string) => (id && idMap.has(id) ? idMap.get(id) : id);

    const rows: Record<Sub, { id: string; tripId: string }[]> = {
      stops: own(data.stops).map((s) => ({ ...s, wishId: relink(s.wishId) })),
      wishes: own(data.wishes).map((w) => normalizeWish({ ...w, doneStopId: relink(w.doneStopId), stopId: relink(w.stopId) })),
      bookings: own(data.bookings).map(normalizeBooking),
      expenses: own(data.expenses).map((e) => ({ ...e, stopId: relink(e.stopId), bookingId: relink(e.bookingId) })),
      packingItems: own(data.packingItems),
    };

    // Ghi lần lượt: thay thế thì xoá mục cũ trước, chuyến đi, rồi các mục con (tối đa 450 thao tác mỗi lô)
    const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
    if (existing && choice === 'replace') {
      for (const sub of SUBS) for (const r of rowsOf(mine, trip.id, sub) ?? []) ops.push((b) => b.delete(doc(firestore, 'trips', trip.id, sub, r.id)));
    }
    const { ownerId: _o, memberIds: _m, roles: _r, ...plain } = trip;
    const access = existing
      ? { ownerId: existing.ownerId, memberIds: existing.memberIds, roles: existing.roles }
      : { ownerId: uid, memberIds: [uid], roles: { [uid]: 'owner' } };
    const name = existing && choice === 'replace' ? trip.name : existing ? `${trip.name} (bản nhập)` : trip.name;
    ops.push((b) => b.set(doc(firestore, 'trips', tripId), { ...plain, ...access, id: tripId, name, updatedAt: Date.now() }));
    for (const sub of SUBS) for (const r of rows[sub]) ops.push((b) => b.set(doc(firestore, 'trips', tripId, sub, r.id), r));
    for (let i = 0; i < ops.length; i += 450) {
      const b = writeBatch(firestore);
      ops.slice(i, i + 450).forEach((op) => op(b));
      // Không chờ mạng: Firestore lưu trên máy trước rồi tự gửi lên
      b.commit().catch((e) => {
        console.error('Không nhập được:', e);
        alert(`Không lưu được chuyến "${trip.name}" vừa nhập. Thử lại sau.`);
      });
    }

    if (!existing) result.added++;
    else if (choice === 'replace') result.replaced++;
    else result.copied++;
  }
  return result;
}
