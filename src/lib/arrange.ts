// Xếp các mục Muốn làm vào ngày: phần tính toán (không gọi mạng).
// AI Gemini quyết định ngày; app đo khoảng cách thật để AI có số liệu, rồi kiểm tra lại câu trả lời.
import type { Stop, TripPlace, Wish } from '../data/db';
import { haversineKm } from './travel';

/** Mục có thể xếp: chưa làm, có vị trí, chưa thành điểm trong lịch trình */
export function arrangeCandidates(wishes: Wish[], stops: Stop[]) {
  const scheduled = new Set(stops.map((s) => s.wishId).filter(Boolean));
  const open = wishes.filter((w) => !w.done && !scheduled.has(w.id));
  return {
    todo: open.filter((w) => w.lat !== undefined && w.lng !== undefined),
    /** Không có vị trí: không xếp được (thường là món ăn chưa gắn quán) */
    noPlace: open.filter((w) => w.lat === undefined || w.lng === undefined),
  };
}

const at = (w: Wish) => ({ lat: w.lat!, lng: w.lng! });

/** Điểm gần nhất trong lịch trình (của một ngày, hoặc cả chuyến nếu không ghi ngày) */
export function nearestStop(w: Wish, stops: Stop[], day?: number): { stop: Stop; km: number } | undefined {
  let best: { stop: Stop; km: number } | undefined;
  for (const s of stops) {
    // Bỏ qua điểm tạo từ chính mục này (đã thêm vào lịch trình)
    if ((day !== undefined && s.day !== day) || s.wishId === w.id) continue;
    const km = haversineKm(at(w), s);
    if (!best || km < best.km) best = { stop: s, km };
  }
  return best;
}

/** Nơi ở của từng ngày: sáng đi từ đâu, tối về đâu */
export type DayLodging = { start?: TripPlace; end?: TripPlace };

/** Chỗ gần nhất của một ngày để so khoảng cách: các điểm của ngày, và nơi ở sáng đi / tối về */
export function nearestOfDay(w: Wish, stops: Stop[], day: number, lodging?: DayLodging): { name: string; km: number; home: boolean } | undefined {
  const s = nearestStop(w, stops, day);
  let best = s && { name: s.stop.name, km: s.km, home: false };
  for (const h of [lodging?.start, lodging?.end]) {
    if (!h) continue;
    const km = haversineKm(at(w), h);
    if (!best || km < best.km) best = { name: h.name, km, home: true };
  }
  return best;
}

export const kmText = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)} km`);

const kindText = (w: Wish) => (w.kind === 'food' ? `món ăn${w.where ? `, ăn ở ${w.where}` : ''}` : w.photo ? 'chỗ chụp ảnh' : 'điểm đến');

/**
 * Đề bài cho AI: lịch trình từng ngày, các mục cần xếp kèm khoảng cách đã đo.
 * Mỗi mục có mã W1, W2… để AI trả lời đúng mục.
 */
export function arrangePrompt(opts: { tripText: string; dayLabels: string[]; stops: Stop[]; todo: Wish[]; lodging?: DayLodging[]; request?: string }): string {
  const { dayLabels, stops, todo, lodging = [] } = opts;
  const days = dayLabels.length;
  const dayLines = dayLabels.map((label, d) => {
    const list = stops.filter((s) => s.day === d).sort((a, b) => a.order - b.order);
    const l = lodging[d];
    const home = [l?.start && `sáng đi từ nơi ở ${l.start.name}`, l?.end && `tối ngủ ở ${l.end.name}`].filter(Boolean).join(', ');
    return `- Ngày ${d + 1} (${label}): ${list.length ? list.map((s) => `${s.time ? s.time + ' ' : ''}${s.name}`).join(' → ') : 'CHƯA CÓ ĐIỂM'} (${list.length} điểm)${home ? `; ${home}` : ''}`;
  });
  const wishLines = todo.map((w, i) => {
    const near = Array.from({ length: days }, (_, d) => {
      const n = nearestOfDay(w, stops, d, lodging[d]);
      return n ? `Ngày ${d + 1}: ${kmText(n.km)} (gần ${n.home ? 'nơi ở ' : ''}${n.name})` : undefined;
    }).filter(Boolean);
    const neighbours = todo
      .map((o, j) => ({ j, km: j === i ? Infinity : haversineKm(at(w), at(o)) }))
      .filter((x) => x.km <= 15)
      .sort((a, b) => a.km - b.km)
      .slice(0, 5)
      .map((x) => `W${x.j + 1} ${kmText(x.km)}`);
    return [
      `W${i + 1}. ${w.name} (${kindText(w)})`,
      near.length ? `  Cách lịch trình: ${near.join('; ')}` : '  Lịch trình chưa có điểm nào để so',
      neighbours.length ? `  Gần các mục khác: ${neighbours.join(', ')}` : '  Không gần mục nào khác (trong 15 km)',
      w.day !== undefined && w.day < days ? `  Gia đình đang định làm vào Ngày ${w.day + 1}` : '',
      w.notes ? `  Ghi chú: ${w.notes.slice(0, 120)}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });
  return `${opts.tripText}

LỊCH TRÌNH HIỆN CÓ (${days} ngày):
${dayLines.join('\n')}

CÁC MỤC "MUỐN LÀM" CẦN XẾP NGÀY (khoảng cách là đường chim bay, app đã đo):
${wishLines.join('\n')}

NHIỆM VỤ: xếp mỗi mục W vào MỘT ngày (số ngày đếm từ 1), để mỗi ngày đi các điểm gần nhau, không chạy đi chạy lại.
- Ưu tiên ngày có điểm GẦN mục đó nhất (theo số km ở trên). Nơi ở sáng đi và tối về của mỗi ngày cũng tính: mục gần nơi ở ngày nào thì hợp ngày đó (đi trên đường đi hoặc gần chỗ ngủ).
- Các mục gần nhau nên vào cùng một ngày. Ngày CHƯA CÓ ĐIỂM: dùng để chứa một cụm mục gần nhau.
- Một ngày không nên quá khoảng 6 điểm (tính cả điểm đã có). Ngày đầu và ngày cuối thường mất thời gian đi đường, xếp ít hơn.
- Mục gia đình "đang định" làm vào ngày nào thì giữ ngày đó, trừ khi quá xa (trên 30 km) so với các điểm của ngày đó.
- Mục quá xa mọi ngày (trên khoảng 40 km) và không có ngày trống hợp lý: day = 0 (để sau), nói rõ vì sao.
- Lý do (why): 1 câu ngắn, nói gần điểm nào và nên đi buổi nào nếu hợp (vd. chụp ảnh sáng sớm, chợ đêm buổi tối).
${opts.request?.trim() ? `Yêu cầu thêm của gia đình: ${opts.request.trim()}` : ''}`.trim();
}

/** Câu trả lời AI: mỗi mục một dòng */
export interface RawPick {
  id: string;
  day: number;
  why?: string;
}

export interface ArrangePick {
  wish: Wish;
  /** Ngày (đếm từ 0). undefined = để sau */
  day?: number;
  why: string;
  /** Điểm gần nhất trong ngày đó: điểm mới đứng ngay sau điểm này */
  after?: { stop: Stop; km: number };
}

/** Đọc câu trả lời của AI: bỏ mã lạ, ngày ngoài chuyến; mục AI quên thì cho vào "để sau" */
export function readPicks(raw: RawPick[], todo: Wish[], stops: Stop[], days: number): ArrangePick[] {
  const byId = new Map(todo.map((w, i) => [`W${i + 1}`, w]));
  const picks = new Map<string, ArrangePick>();
  for (const r of raw ?? []) {
    const wish = byId.get(String(r.id ?? '').trim().toUpperCase());
    if (!wish || picks.has(wish.id)) continue;
    const d = Number.isInteger(r.day) && r.day >= 1 && r.day <= days ? r.day - 1 : undefined;
    picks.set(wish.id, { wish, day: d, why: r.why?.trim() || (d === undefined ? 'Xa các ngày khác.' : ''), after: d === undefined ? undefined : nearestStop(wish, stops, d) });
  }
  for (const w of todo) if (!picks.has(w.id)) picks.set(w.id, { wish: w, why: 'AI chưa xếp mục này.' });
  return todo.map((w) => picks.get(w.id)!);
}
