// "Trang xem được": một file .html tự chứa (không cần mạng, không cần cài app) để gửi qua Zalo, email…
// Người nhận mở bằng trình duyệt trên điện thoại là xem được lịch trình. Không kèm mã đặt chỗ, ảnh vé.
import { timeOrder } from './timeOrder';
import { isPending, normalizeBooking, type Booking, type Stop, type Trip } from '../data/db';
import { dateOfDay, dayCount, dayLabel, formatDate, formatMinutes, moneyTotals } from '../data/repo';
import { slug } from './backup';
import { rowsOf, whenLoaded } from '../data/store';
import { coverOf } from './covers';
import { directionsUrl, viewUrl } from './gmaps';
import { formatVND, perPersonText } from './money';
import { stopIcon } from './stopKinds';
import { kindOf } from '../components/BookingList';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const COLORS = ['#0f766e', '#c2410c', '#7c3aed', '#0369a1', '#be123c', '#4d7c0f', '#a16207'];

function stopHtml(s: Stop, i: number) {
  const extra = [
    s.stayMinutes && `ở ${formatMinutes(s.stayMinutes)}`,
    s.address && esc(s.address),
  ].filter(Boolean);
  return `<li class="stop">
  <div class="time">${s.time ?? ''}</div>
  <div class="num" style="background:${COLORS[s.day % 7]}">${i + 1}</div>
  <div class="body">
    <b>${stopIcon(s)} ${esc(s.name)}</b>
    ${extra.length ? `<div class="sub">${extra.join(' · ')}</div>` : ''}
    ${s.notes ? `<div class="note">${esc(s.notes)}</div>` : ''}
    ${s.caution ? `<div class="warn">⚠ ${esc(s.caution)}</div>` : ''}
    ${s.foods?.length ? `<div class="food">🍜 Nên ăn: ${esc(s.foods.join(', '))}</div>` : ''}
    <div class="links"><a href="${directionsUrl(s.lat, s.lng)}">Chỉ đường</a><a href="${esc(viewUrl(s))}">Xem bản đồ</a></div>
  </div>
</li>`;
}

function bookingLine(b: Booking) {
  const when = b.datetime ? `${formatDate(b.datetime.slice(0, 10)).slice(0, 5)}${b.datetime.length > 10 ? ` ${b.datetime.slice(11, 16)}` : ''}` : '';
  return `<li>${kindOf(b.kind).icon} ${esc(b.title)}${when ? ` <span class="muted">· ${when}</span>` : ''}${isPending(b) ? ' <span class="pill">chưa đặt</span>' : ''}</li>`;
}

export function buildTripHtml(trip: Trip, stops: Stop[], bookings: Booking[], money?: { planned: number }) {
  const days = dayCount(trip.startDate, trip.endDate);
  const cover = coverOf(trip);
  const heroBg = cover.photo
    ? `linear-gradient(180deg,rgba(0,0,0,0) 30%,rgba(0,0,0,.6)),url(${cover.photo}) center/cover`
    : `linear-gradient(135deg,${cover.from},${cover.to})`;
  const meta = [
    `${formatDate(trip.startDate)} – ${formatDate(trip.endDate)}`,
    `${days} ngày`,
    trip.people && trip.people > 1 && `${trip.people} người`,
  ].filter(Boolean);

  const dayBlocks = Array.from({ length: days }, (_, d) => {
    const list = timeOrder(stops.filter((s) => s.day === d));
    const date = dateOfDay(trip.startDate, d);
    const evs = bookings.filter((b) => b.datetime?.slice(0, 10) === date);
    const note = trip.dayNotes?.[d];
    return `<section class="day">
  <h2><span class="dot" style="background:${COLORS[d % 7]}"></span>Ngày ${d + 1} <span class="muted">· ${dayLabel(trip.startDate, d)}</span></h2>
  ${note ? `<p class="daynote">⚠ ${esc(note)}</p>` : ''}
  ${evs.length ? `<ul class="events">${evs.map(bookingLine).join('')}</ul>` : ''}
  ${list.length ? `<ol class="stops">${list.map(stopHtml).join('')}</ol>` : '<p class="muted">Chưa có điểm nào.</p>'}
</section>`;
  }).join('\n');

  const moneyLine =
    money && (money.planned || trip.budget)
      ? `<p class="money">💰 ${trip.budget ? `Ngân sách ${formatVND(trip.budget)}` : `Dự kiến ${formatVND(money.planned)}`}${
          perPersonText(trip.budget || money.planned, trip.people) ? ` · ${perPersonText(trip.budget || money.planned, trip.people)}` : ''
        }</p>`
      : '';

  return `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(trip.name)}</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,system-ui,"Segoe UI",Roboto,sans-serif;background:#f3f4f6;color:#111827;line-height:1.45}
main{max-width:640px;margin:0 auto;padding:12px 12px 40px}
.hero{border-radius:18px;min-height:170px;padding:16px;color:#fff;display:flex;flex-direction:column;justify-content:flex-end;background:${heroBg};text-shadow:0 1px 3px rgba(0,0,0,.35)}
.hero .emoji{font-size:3rem;line-height:1}.hero h1{margin:6px 0 2px;font-size:1.6rem}.hero p{margin:0;opacity:.95}
.card,.day{background:#fff;border-radius:14px;padding:12px 14px;margin-top:12px}
h2{font-size:1.05rem;margin:2px 0 8px;display:flex;align-items:center;gap:8px}.dot{width:10px;height:10px;border-radius:50%;display:inline-block}
.muted{color:#6b7280;font-weight:400}.money{margin:12px 2px 0;font-weight:600}
.daynote{background:#fffbeb;border-radius:10px;padding:8px 10px;margin:0 0 8px;font-size:.9rem}
.events{list-style:none;padding:0;margin:0 0 8px;font-size:.9rem}.events li{padding:4px 0}
.pill{background:#fee2e2;color:#b91c1c;border-radius:99px;padding:1px 8px;font-size:.75rem}
.stops{list-style:none;margin:0;padding:0}.stop{display:flex;gap:10px;padding:10px 0;border-top:1px solid #e5e7eb}
.stop:first-child{border-top:0}.time{flex:0 0 42px;font-weight:700;font-size:.85rem;text-align:right;padding-top:2px;font-variant-numeric:tabular-nums}
.num{flex:0 0 24px;height:24px;border-radius:50%;background:#0f766e;color:#fff;font-size:.75rem;font-weight:700;display:grid;place-items:center}
.body{flex:1;min-width:0}.sub,.note{font-size:.85rem;color:#4b5563}.warn{font-size:.85rem;color:#b45309}.food{font-size:.85rem;color:#c2410c}
.links{display:flex;gap:14px;margin-top:4px;font-size:.85rem}.links a{color:#0f766e;font-weight:600;text-decoration:none}
.notes{white-space:pre-wrap}footer{text-align:center;color:#9ca3af;font-size:.8rem;margin-top:20px}
</style></head><body><main>
<header class="hero">${cover.emoji ? `<div class="emoji">${cover.emoji}</div>` : ''}<h1>${esc(trip.name)}</h1><p>${esc([trip.destination, ...meta].filter(Boolean).join(' · '))}</p></header>
${moneyLine}
${bookings.filter((b) => !b.datetime).length ? `<section class="card"><h2>Đặt chỗ</h2><ul class="events">${bookings.filter((b) => !b.datetime).map(bookingLine).join('')}</ul></section>` : ''}
${dayBlocks}
${trip.notes.trim() ? `<section class="card"><h2>📝 Ghi chú</h2><p class="notes">${esc(trip.notes.trim())}</p></section>` : ''}
<footer>Tạo bằng app Du lịch của mình · ${formatDate(new Date().toISOString().slice(0, 10))}</footer>
</main></body></html>`;
}

/** Tạo file .html và mở bảng Chia sẻ (hoặc tải về nếu máy không chia sẻ được file) */
export async function shareTripPage(tripId: string, opts: { money: boolean }) {
  const s = await whenLoaded([tripId]);
  const trip = s.trips?.get(tripId);
  if (!trip) return;
  const stops = rowsOf(s, tripId, 'stops') ?? [];
  const bookings = rowsOf(s, tripId, 'bookings') ?? [];
  const expenses = opts.money ? (rowsOf(s, tripId, 'expenses') ?? []) : [];
  const html = buildTripHtml(
    trip,
    stops,
    bookings.map(normalizeBooking),
    opts.money ? { planned: moneyTotals(expenses).planned } : undefined,
  );
  const filename = `${slug(trip.name)}.html`;
  const file = new File([html], filename, { type: 'text/html' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: trip.name });
      return;
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
