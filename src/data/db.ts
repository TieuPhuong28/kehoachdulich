import Dexie, { type EntityTable } from 'dexie';

/** Vị trí chính của chuyến đi: nơi ở (homestay, khách sạn) hoặc trung tâm nơi đến. */
export interface TripPlace {
  name: string;
  lat: number;
  lng: number;
  address?: string;
  /** Link Google Maps người dùng dán, để mở lại đúng địa điểm */
  gmapsUrl?: string;
}

/** Một chuyến đi. Ngày lưu dạng 'YYYY-MM-DD' (giờ Việt Nam). */
export interface Trip {
  id: string;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  notes: string;
  /** Mã ảnh bìa, xem lib/covers.ts */
  cover?: string;
  /** 📍 Điểm đến chính trên bản đồ */
  place?: TripPlace;
  /** Lưu ý trong ngày, theo số thứ tự ngày (0 = ngày đầu) */
  dayNotes?: Record<number, string>;
  /** Số người đi (để tính tiền mỗi người). Không có = chưa nhập */
  people?: number;
  /** Ngân sách cả chuyến (đồng), riêng với tổng các khoản dự kiến */
  budget?: number;
  /** Ảnh bìa từ máy: data URL JPEG đã nén (khoảng 100 KB). Có thì dùng thay bìa màu */
  coverPhoto?: string;
  /** Tên từng người đi, để chia tiền. Có thì số người = số tên */
  members?: string[];
  createdAt: number;
  updatedAt: number;
}

/** Một điểm dừng trong lịch trình. day = 0 là ngày đầu tiên. */
export interface Stop {
  id: string;
  tripId: string;
  day: number;
  order: number;
  name: string;
  lat: number;
  lng: number;
  address?: string;
  /** Giờ dự kiến 'HH:MM' */
  time?: string;
  /** Thời gian ở lại, tính bằng phút */
  stayMinutes?: number;
  notes?: string;
  gmapsUrl?: string;
  /** ⚠ Lưu ý ở điểm này */
  caution?: string;
  /** 🍜 Món nên ăn ở đây / gần đây */
  foods?: string[];
  /** Lúc bấm "Đã tới" (ms) */
  visitedAt?: number;
  /** Điểm này được xếp từ một mục Muốn làm */
  wishId?: string;
  /** Loại điểm (🍜 ☕ 🏞️…). Không có thì app đoán theo tên */
  kind?: StopKind;
}

export type StopKind = 'food' | 'cafe' | 'nature' | 'sight' | 'culture' | 'photo' | 'shop' | 'stay' | 'other';

export type BookingKind = 'flight' | 'train' | 'bus' | 'hotel' | 'other';

export interface Booking {
  id: string;
  tripId: string;
  kind: BookingKind;
  title: string;
  code?: string;
  /** 'YYYY-MM-DD' hoặc 'YYYY-MM-DDTHH:MM' */
  datetime?: string;
  /** Ngày trả phòng (khách sạn), 'YYYY-MM-DD' */
  endDate?: string;
  notes?: string;
  /** Ảnh vé, dạng data URL đã nén */
  image?: string;
  /** 'pending' = chưa đặt. Không có = đã đặt (dữ liệu cũ) */
  status?: BookingStatus;
}

export type BookingStatus = 'pending' | 'booked';

/** Dữ liệu cũ ghi "(chưa đặt)" ngay trong tên: tách ra thành trạng thái. */
export function normalizeBooking<T extends Booking>(b: T): T {
  if (b.status || !/\(\s*chưa đặt\s*\)/i.test(b.title)) return b;
  return { ...b, status: 'pending', title: b.title.replace(/\s*\(\s*chưa đặt\s*\)\s*/i, ' ').trim() };
}
export const isPending = (b: Booking) => b.status === 'pending';

export interface PackingItem {
  id: string;
  tripId: string;
  name: string;
  packed: boolean;
  /** Nhóm đồ, ví dụ 'Giấy tờ' */
  group?: string;
  /** Thứ tự thêm vào */
  order?: number;
}

export type WishKind = 'place' | 'food' | 'checkin';

/** Một điều muốn làm trong chuyến đi: điểm đến, món ăn, chỗ check-in. */
export interface Wish {
  id: string;
  tripId: string;
  kind: WishKind;
  name: string;
  lat?: number;
  lng?: number;
  address?: string;
  gmapsUrl?: string;
  /** Món ăn: ăn ở đâu (tên quán, ghi tay) */
  where?: string;
  notes?: string;
  order: number;
  done: boolean;
  /** Ngày đạt, 'YYYY-MM-DD' */
  doneAt?: string;
  /** Câu cảm nhận */
  doneNote?: string;
  /** Đạt được ở điểm nào trong lịch trình */
  doneStopId?: string;
}

export type ExpenseCategory = 'transport' | 'lodging' | 'food' | 'ticket' | 'shopping' | 'other';

/**
 * Một khoản tiền của chuyến đi (đơn vị: đồng).
 * planned = tiền dự kiến, actual = tiền đã trả thật. Có thể chỉ có một trong hai:
 * chỉ planned = chưa chi; chỉ actual = khoản phát sinh ngoài kế hoạch.
 */
export interface Expense {
  id: string;
  tripId: string;
  category: ExpenseCategory;
  title: string;
  planned?: number;
  actual?: number;
  /** Ngày thứ mấy của chuyến (0 = ngày đầu). Không có = chung cả chuyến */
  day?: number;
  /** Chi ở điểm nào trong lịch trình */
  stopId?: string;
  /** Tiền của một đặt chỗ (sửa trong form đặt chỗ) */
  bookingId?: string;
  /** Ai trả khoản này (tên trong trip.members), để chia tiền */
  paidBy?: string;
  notes?: string;
  createdAt: number;
}

class TravelDB extends Dexie {
  trips!: EntityTable<Trip, 'id'>;
  stops!: EntityTable<Stop, 'id'>;
  bookings!: EntityTable<Booking, 'id'>;
  packingItems!: EntityTable<PackingItem, 'id'>;
  wishes!: EntityTable<Wish, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;

  constructor() {
    super('du-lich');
    this.version(1).stores({
      trips: 'id, startDate',
      stops: 'id, tripId, [tripId+day]',
      bookings: 'id, tripId',
      packingItems: 'id, tripId',
    });
    this.version(2).stores({ wishes: 'id, tripId' });
    this.version(3).stores({ expenses: 'id, tripId' });
    this.version(4)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('bookings')
          .toCollection()
          .modify((b: Booking) => {
            const n = normalizeBooking(b);
            b.title = n.title;
            if (n.status) b.status = n.status;
          }),
      );
  }
}

export const db = new TravelDB();
