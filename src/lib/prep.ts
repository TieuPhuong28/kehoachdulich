// Những việc chuẩn bị còn thiếu, để nhắc ở đầu chuyến đi và trong tab Chuẩn bị.
import { isPending, type Booking, type Trip } from '../data/db';

const TRANSPORT = new Set(['flight', 'train', 'bus']);

export interface PrepAlerts {
  /** Đặt chỗ còn "chưa đặt" */
  pending: Booking[];
  /** Có chiều đi nhưng chưa có chuyến nào về vào ngày cuối */
  noReturn: boolean;
  /** Chuyến nhiều ngày mà chưa có chỗ ở nào */
  noLodging: boolean;
}

export function prepAlerts(trip: Trip, bookings: Booking[]): PrepAlerts {
  const transport = bookings.filter((b) => TRANSPORT.has(b.kind));
  const dateOf = (b: Booking) => b.datetime?.slice(0, 10);
  const hasOutbound = transport.some((b) => dateOf(b) === trip.startDate);
  const hasReturn = transport.some((b) => {
    const d = dateOf(b);
    return !!d && d > trip.startDate && d >= trip.endDate;
  });
  return {
    pending: bookings.filter(isPending),
    noReturn: trip.endDate > trip.startDate && hasOutbound && !hasReturn,
    noLodging: trip.endDate > trip.startDate && !bookings.some((b) => b.kind === 'hotel'),
  };
}

export const alertCount = (a: PrepAlerts) => a.pending.length + Number(a.noReturn) + Number(a.noLodging);

/** "2 chỗ chưa đặt · chưa có chiều về" */
export function alertText(a: PrepAlerts): string {
  return [
    a.pending.length > 0 && `${a.pending.length} chỗ chưa đặt`,
    a.noReturn && 'chưa có chiều về',
    a.noLodging && 'chưa có chỗ ở',
  ]
    .filter(Boolean)
    .join(' · ');
}
