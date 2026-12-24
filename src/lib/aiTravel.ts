// Trợ lý du lịch: lên lịch trình và gợi ý, dựa trên dữ liệu chuyến đi.
import type { Stop, StopKind, Trip, Wish, WishKind } from '../data/db';
import { STOP_KINDS } from './stopKinds';
import { dayCount, dayLabel } from '../data/repo';
import { AiError, generateJSON, type Schema } from './ai';
import { arrangePrompt, readPicks, type ArrangePick, type RawPick } from './arrange';
import { dayBases, hasOwnStays } from './stays';
import { searchPlaces } from './geocode';
import { textOf, type DayWeather } from './weather';

const SYSTEM = `Bạn là hướng dẫn viên du lịch người Việt, rất thạo du lịch trong nước Việt Nam.
Bạn giúp một gia đình lên kế hoạch chuyến đi tự túc (thường tự lái xe hoặc đi xe khách).
Nguyên tắc:
- Chỉ gợi ý địa điểm CÓ THẬT, đang hoạt động, dùng đúng tên phổ biến người Việt hay gọi (để tìm được trên bản đồ).
- Mỗi điểm chỉ là MỘT địa điểm cụ thể, không viết kiểu "A hoặc B".
- Không bịa số điện thoại, giờ mở cửa cụ thể. Nếu cần lưu ý thì nói chung chung ("nên hỏi trước giờ mở cửa").
- Khi được hỏi giá: chỉ đưa KHOẢNG giá phổ biến mỗi người (đồng), làm tròn hàng nghìn; miễn phí thì 0. Không khẳng định giá chính xác.
- Sắp xếp các điểm trong một ngày theo đường đi hợp lý, không chạy đi chạy lại. Tính thời gian di chuyển đường đèo, đường núi.
- Hợp thời tiết và mùa (ví dụ trời lạnh, mùa mưa, mùa hoa).
- Viết tiếng Việt có dấu, ngắn gọn, thân thiện.
- Toạ độ lat/lng: ước lượng gần đúng vị trí, dùng để tìm trên bản đồ.`;

export interface TripContext {
  trip: Trip;
  stops: Stop[];
  wishes: Wish[];
  weather?: (DayWeather | undefined)[];
}

/** Tóm tắt chuyến đi thành đoạn văn cho AI */
function describeTrip({ trip, stops, wishes, weather }: TripContext): string {
  const days = dayCount(trip.startDate, trip.endDate);
  const lines = [
    `Chuyến đi: ${trip.name}`,
    `Nơi đến: ${trip.destination || '(chưa ghi)'}`,
    trip.place && `Điểm đến chính${hasOwnStays(trip) ? '' : ' / nơi ở'}: ${trip.place.name}${trip.place.address ? ` (${trip.place.address})` : ''}, toạ độ ${trip.place.lat.toFixed(4)}, ${trip.place.lng.toFixed(4)}`,
    `Thời gian: ${days} ngày, từ ${trip.startDate} đến ${trip.endDate}`,
    `Số người đi: ${trip.people ?? 1}`,
    trip.budget && `Ngân sách cả chuyến: khoảng ${Math.round(trip.budget / 1000)} nghìn đồng`,
  ];
  // Chuyến đổi nơi ở giữa chừng: ghi rõ từng ngày sáng đi từ đâu, tối ngủ ở đâu
  const moving = hasOwnStays(trip);
  for (let d = 0; d < days; d++) {
    const list = stops.filter((s) => s.day === d);
    const w = weather?.[d];
    const { start, end } = moving ? dayBases(trip, d, days) : {};
    const home = [start && `sáng đi từ ${start.name}`, end && `tối ngủ ở ${end.name} (${end.lat.toFixed(4)}, ${end.lng.toFixed(4)})`].filter(Boolean).join(', ');
    lines.push(
      `Ngày ${d + 1} (${dayLabel(trip.startDate, d)})${w ? ` - thời tiết: ${textOf(w)}, ${Math.round(w.tMin)}–${Math.round(w.tMax)}°C, ${w.rainPct !== undefined ? `khả năng mưa ${w.rainPct}%` : ''}` : ''}${home ? ` - ${home}` : ''}: ` +
        (list.length ? list.map((s) => `${s.time ? s.time + ' ' : ''}${s.name}`).join(' → ') : 'chưa có điểm'),
    );
  }
  if (moving) lines.push('Gia đình đổi nơi ở giữa chuyến: mỗi ngày đi từ nơi ở đêm trước, cuối ngày về nơi ở đêm đó. Xếp điểm theo hướng đi đó.');
  const kindOf = (w: Wish) => (w.kind === 'food' ? 'món ăn' : w.photo ? 'chỗ chụp ảnh' : 'điểm đến');
  if (wishes.length) lines.push(`Danh sách muốn làm: ${wishes.map((w) => `${w.name} (${kindOf(w)}${w.done ? ', đã làm' : ''})`).join('; ')}`);
  if (trip.notes.trim()) lines.push(`Ghi chú của gia đình: ${trip.notes.trim().slice(0, 600)}`);
  return lines.filter(Boolean).join('\n');
}

// ---------- Lên lịch trình ----------

/** So tên địa điểm: bỏ dấu, chữ hoa, và chữ "bản", "thác"… ở đầu không ảnh hưởng */
function normName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/^(ban|thac|doi|rung|cau|cho|quan|khu du lich)\s+/, '')
    .trim();
}

export interface AiStop {
  name: string;
  time?: string;
  stayMinutes?: number;
  note?: string;
  caution?: string;
  foods?: string[];
  lat?: number;
  lng?: number;
  kind?: StopKind;
  /** Khoảng giá mỗi người (đồng), AI ước tính. 0 = miễn phí */
  priceMin?: number;
  priceMax?: number;
}
export interface AiDay {
  day: number;
  dayNote?: string;
  stops: AiStop[];
}

export type Pace = 'relaxed' | 'normal' | 'packed';
export const PACES: { id: Pace; label: string; text: string }[] = [
  { id: 'relaxed', label: 'Thong thả', text: '2–3 điểm mỗi ngày, nghỉ ngơi nhiều' },
  { id: 'normal', label: 'Vừa phải', text: '3–4 điểm mỗi ngày' },
  { id: 'packed', label: 'Đi nhiều', text: '5–6 điểm mỗi ngày, đi sớm về muộn' },
];
export const INTERESTS = ['Thiên nhiên, thác, đồi', 'Bản làng, văn hoá', 'Ẩm thực địa phương', 'Check-in chụp ảnh', 'Có trẻ nhỏ', 'Có người lớn tuổi', 'Chợ, mua đặc sản'];

const planSchema: Schema = {
  type: 'OBJECT',
  properties: {
    days: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          day: { type: 'INTEGER', description: 'Số thứ tự ngày, bắt đầu từ 1' },
          dayNote: { type: 'STRING', description: 'Lưu ý chung cho cả ngày, 1 câu' },
          stops: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                name: { type: 'STRING', description: 'Tên địa điểm có thật, tên phổ biến' },
                time: { type: 'STRING', description: 'Giờ đến dự kiến HH:MM' },
                stayMinutes: { type: 'INTEGER', description: 'Thời gian ở lại, phút' },
                note: { type: 'STRING', description: 'Làm gì ở đây, 1 câu' },
                caution: { type: 'STRING', description: 'Lưu ý nếu có: đường, thời tiết, đặt trước…' },
                foods: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Món nên ăn ở đây hoặc gần đây' },
                kind: {
                  type: 'STRING',
                  enum: STOP_KINDS.map((k) => k.id),
                  description: `Loại điểm: ${STOP_KINDS.map((k) => `${k.id} = ${k.label}`).join(', ')}`,
                },
                priceMin: { type: 'INTEGER', description: 'Chi phí thấp mỗi người ở đây (vé vào cửa hoặc bữa ăn), đồng. Miễn phí = 0' },
                priceMax: { type: 'INTEGER', description: 'Chi phí cao mỗi người ở đây, đồng' },
                lat: { type: 'NUMBER' },
                lng: { type: 'NUMBER' },
              },
              required: ['name', 'time', 'stayMinutes', 'note', 'lat', 'lng', 'kind', 'priceMin', 'priceMax'],
            },
          },
        },
        required: ['day', 'stops'],
      },
    },
  },
  required: ['days'],
};

export async function planItinerary(
  ctx: TripContext,
  opts: { days: number[]; pace: Pace; interests: string[]; request: string },
): Promise<AiDay[]> {
  const pace = PACES.find((p) => p.id === opts.pace)!;
  const perDay = { relaxed: 3, normal: 4, packed: 6 }[opts.pace];
  const existing = [...new Set(ctx.stops.map((s) => s.name))];
  const need = opts.days
    .map((d) => {
      const have = ctx.stops.filter((s) => s.day === d).length;
      const add = Math.max(1, perDay - have);
      return `- Ngày ${d + 1}: đã có ${have} điểm, gợi ý thêm ${add} điểm MỚI`;
    })
    .join('\n');
  const prompt = `${describeTrip(ctx)}

NHIỆM VỤ: gợi ý điểm MỚI cho các ngày sau (chỉ trả về đúng các ngày này, số ngày đếm từ 1):
${need}
Nhịp độ: ${pace.label} (${pace.text}).
${opts.interests.length ? `Gia đình thích / lưu ý: ${opts.interests.join(', ')}.` : ''}
${opts.request.trim() ? `Yêu cầu thêm: ${opts.request.trim()}` : ''}

TUYỆT ĐỐI KHÔNG gợi ý lại các điểm đã có sau đây (kể cả viết tên khác đi): ${[...existing, ctx.trip.place?.name].filter(Boolean).join('; ') || '(chưa có)'}.
- Không gợi ý nơi ở (homestay, khách sạn) làm điểm tham quan.
- Ưu tiên các mục trong "Danh sách muốn làm" CHƯA có trong lịch trình.
- Giờ đến của điểm mới phải nằm vào khoảng trống giữa các điểm đã có trong ngày, không trùng giờ.
- Ngày đầu tính thời gian đi tới nơi, ngày cuối chừa thời gian về.
- Có thể gợi ý chỗ ăn trưa/tối (quán hoặc khu ăn uống có thật) như một điểm.
- Mỗi điểm: ghi loại (kind) và khoảng chi phí mỗi người (priceMin–priceMax): vé vào cửa với điểm tham quan, một bữa với chỗ ăn, một đồ uống với quán cà phê.`;
  const res = await generateJSON<{ days: AiDay[] }>(SYSTEM, prompt, planSchema);
  // AI đôi khi lặp lại điểm đã có trong lịch trình (hoặc lặp giữa các ngày): bỏ đi
  // Điểm đến chính (nơi ở) đã có dấu 🏠 trên bản đồ, không thêm thành điểm
  const seen = new Set([...ctx.stops.map((s) => normName(s.name)), ...(ctx.trip.place ? [normName(ctx.trip.place.name)] : [])]);
  const raw = (res.days ?? []).filter((d) => opts.days.includes(d.day - 1)).reduce((n, d) => n + (d.stops?.length ?? 0), 0);
  const days = (res.days ?? [])
    .map((d) => ({
      ...d,
      day: d.day - 1,
      stops: (d.stops ?? [])
        .filter((s) => {
          const n = normName(s.name ?? '');
          if (!n || seen.has(n)) return false;
          seen.add(n);
          return true;
        })
        .sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99')),
    }))
    .filter((d) => opts.days.includes(d.day) && d.stops.length);
  if (!days.length && raw > 0) {
    throw new AiError('AI chỉ gợi ý lại những điểm đã có trong lịch trình. Bấm thử lại, hoặc ghi ở "Yêu cầu thêm" kiểu "gợi ý chỗ mới".');
  }
  return days;
}

// ---------- Gợi ý điều muốn làm ----------

/** Loại gợi ý của AI: 'checkin' = chỗ chụp ảnh, thêm vào Muốn làm thành điểm đến 📸 */
export type IdeaKind = WishKind | 'checkin';

export interface AiIdea {
  kind: IdeaKind;
  name: string;
  why: string;
  where?: string;
  lat?: number;
  lng?: number;
}

const ideasSchema: Schema = {
  type: 'OBJECT',
  properties: {
    ideas: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          kind: { type: 'STRING', enum: ['place', 'food', 'checkin'] },
          name: { type: 'STRING', description: 'Tên địa điểm có thật, hoặc tên món ăn' },
          why: { type: 'STRING', description: 'Vì sao nên đi / nên ăn, 1 câu ngắn' },
          where: { type: 'STRING', description: 'Món ăn: ăn ở đâu (khu vực, chợ). Bỏ trống nếu là địa điểm' },
          lat: { type: 'NUMBER' },
          lng: { type: 'NUMBER' },
        },
        required: ['kind', 'name', 'why'],
      },
    },
  },
  required: ['ideas'],
};

export async function suggestIdeas(ctx: TripContext, opts: { kinds: IdeaKind[]; request: string }): Promise<AiIdea[]> {
  const names: Record<IdeaKind, string> = { place: 'điểm đến, điểm tham quan', food: 'món ăn đặc sản', checkin: 'chỗ check-in chụp ảnh đẹp' };
  const prompt = `${describeTrip(ctx)}

Gợi ý khoảng 10 ${opts.kinds.map((k) => names[k]).join(', ')} nên thử trong chuyến này, trong bán kính đi lại hợp lý từ nơi đến.
- Không lặp lại những gì đã có trong lịch trình hoặc danh sách muốn làm.
- Hợp mùa và thời tiết của chuyến đi.
- Điểm đến và chỗ check-in cần toạ độ lat/lng gần đúng. Món ăn không cần toạ độ.
${opts.request.trim() ? `Yêu cầu thêm: ${opts.request.trim()}` : ''}`;
  const res = await generateJSON<{ ideas: AiIdea[] }>(SYSTEM, prompt, ideasSchema);
  return (res.ideas ?? []).filter((i) => i.name?.trim() && opts.kinds.includes(i.kind));
}

// ---------- Xếp Muốn làm vào ngày ----------

const arrangeSchema: Schema = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING', description: 'Mã mục, ví dụ W1' },
          day: { type: 'INTEGER', description: 'Ngày xếp vào, đếm từ 1. 0 = để sau (quá xa)' },
          why: { type: 'STRING', description: 'Lý do, 1 câu ngắn' },
        },
        required: ['id', 'day', 'why'],
      },
    },
  },
  required: ['items'],
};

/** Nhờ AI xếp các mục Muốn làm (đã có vị trí) vào các ngày, theo các điểm gần nhau */
export async function arrangeWishes(ctx: TripContext, todo: Wish[], request = ''): Promise<ArrangePick[]> {
  const days = dayCount(ctx.trip.startDate, ctx.trip.endDate);
  // Tóm tắt chuyến đi, bỏ phần lịch trình và danh sách muốn làm (đã ghi chi tiết bên dưới)
  const tripText = describeTrip({ ...ctx, stops: [], wishes: [] })
    .split('\n')
    .filter((l) => !/^Ngày \d+ /.test(l))
    .join('\n');
  const prompt = arrangePrompt({
    tripText,
    dayLabels: Array.from({ length: days }, (_, d) => dayLabel(ctx.trip.startDate, d)),
    stops: ctx.stops,
    todo,
    lodging: Array.from({ length: days }, (_, d) => dayBases(ctx.trip, d, days)),
    request,
  });
  const res = await generateJSON<{ items: RawPick[] }>(SYSTEM, prompt, arrangeSchema);
  return readPicks(res.items ?? [], todo, ctx.stops, days);
}

// ---------- Tìm vị trí thật trên bản đồ ----------

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};

export interface Located {
  lat: number;
  lng: number;
  address?: string;
  /** true = tìm thấy trên bản đồ (Goong hoặc OpenStreetMap); false = dùng toạ độ AI ước đoán */
  found: boolean;
}

/**
 * Tìm vị trí của một địa điểm AI gợi ý: tra bản đồ quanh toạ độ AI đưa ra (hoặc điểm đến chính).
 * Nhận kết quả trong vòng 25 km; không có thì dùng toạ độ AI ước đoán (nếu có).
 */
export async function locate(name: string, guess?: { lat?: number; lng?: number }, base?: { lat: number; lng: number }): Promise<Located | undefined> {
  const g = guess?.lat !== undefined && guess?.lng !== undefined && Math.abs(guess.lat) <= 90 ? { lat: guess.lat, lng: guess.lng! } : undefined;
  const anchor = g ?? base;
  // "Bến xe Giáp Bát hoặc Mỹ Đình" → thử "Bến xe Giáp Bát"; bỏ phần trong ngoặc
  const queries = [...new Set([name, name.split(/\s+(?:hoặc|hay)\s+|\s*\/\s*|\s*\(/i)[0]].map((q) => q.trim()).filter(Boolean))];
  for (const q of queries) {
    try {
      const results = await searchPlaces(q, undefined, anchor, 3);
      const near = anchor
        ? results.map((r) => ({ r, d: km(anchor, r) })).filter((x) => x.d <= 25).sort((a, b) => a.d - b.d)[0]?.r
        : results[0];
      if (near) return { lat: near.lat, lng: near.lng, address: near.address, found: true };
    } catch {
      /* mất mạng: dùng toạ độ ước đoán */
    }
  }
  // Toạ độ AI: chấp nhận nếu nằm trong Việt Nam (điểm xuất phát có thể ở xa điểm đến chính)
  if (g && g.lat >= 8 && g.lat <= 23.5 && g.lng >= 102 && g.lng <= 110) return { ...g, found: false };
  return undefined;
}
