// Sao lưu / khôi phục / gửi chuyến đi bằng file JSON.
import { db, normalizeBooking, type Booking, type Expense, type PackingItem, type Stop, type Trip, type Wish } from '../data/db';
import { newId } from '../data/repo';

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
  const trips = tripIds ? (await db.trips.bulkGet(tripIds)).filter((t): t is Trip => !!t) : await db.trips.toArray();
  const ids = trips.map((t) => t.id);
  const [stops, bookings, packingItems, wishes, expenses] = await Promise.all([
    db.stops.where('tripId').anyOf(ids).toArray(),
    db.bookings.where('tripId').anyOf(ids).toArray(),
    db.packingItems.where('tripId').anyOf(ids).toArray(),
    db.wishes.where('tripId').anyOf(ids).toArray(),
    db.expenses.where('tripId').anyOf(ids).toArray(),
  ]);
  return { format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), trips, stops, bookings, packingItems, wishes, expenses };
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
 * Nhập file. Với chuyến đi đã có trên máy, gọi `onConflict` để hỏi:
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

  for (const trip of data.trips) {
    const existing = await db.trips.get(trip.id);
    const choice = existing ? onConflict(existing) : 'replace';
    const tripId = existing && choice === 'copy' ? newId() : trip.id;
    // Bản sao thì đổi id mới, nhớ lại để nối lại liên kết điểm ↔ mục Muốn làm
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

    const stops = own(data.stops);
    const wishes = own(data.wishes);
    const bookings = own(data.bookings).map(normalizeBooking);
    const expenses = own(data.expenses).map((e) => ({ ...e, stopId: relink(e.stopId), bookingId: relink(e.bookingId) }));
    const linkedStops = stops.map((s) => ({ ...s, wishId: relink(s.wishId) }));
    const linkedWishes = wishes.map((w) => ({ ...w, doneStopId: relink(w.doneStopId) }));

    await db.transaction('rw', [db.trips, db.stops, db.bookings, db.packingItems, db.wishes, db.expenses], async () => {
      if (existing && choice === 'replace') {
        await db.expenses.where('tripId').equals(trip.id).delete();
        await db.wishes.where('tripId').equals(trip.id).delete();
        await db.stops.where('tripId').equals(trip.id).delete();
        await db.bookings.where('tripId').equals(trip.id).delete();
        await db.packingItems.where('tripId').equals(trip.id).delete();
      }
      await db.trips.put({ ...trip, id: tripId, name: tripId === trip.id ? trip.name : `${trip.name} (bản nhập)` });
      await db.stops.bulkPut(linkedStops);
      await db.wishes.bulkPut(linkedWishes);
      await db.bookings.bulkPut(bookings);
      await db.expenses.bulkPut(expenses);
      await db.packingItems.bulkPut(own(data.packingItems));
    });

    if (!existing) result.added++;
    else if (choice === 'replace') result.replaced++;
    else result.copied++;
  }
  return result;
}
