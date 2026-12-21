// Thời tiết từ Open-Meteo (miễn phí cho mục đích cá nhân, không cần key).
//
// Mỗi ngày của chuyến đi được lấy theo một trong ba kiểu:
//  - 'forecast': từ hôm nay tới 15 ngày tới → dự báo
//  - 'actual':   ngày đã qua → thời tiết thực tế
//  - 'climate':  còn xa hơn 15 ngày → "thường gặp", tính từ cùng ngày của 5 năm trước
import { useEffect, useState } from 'react';
import { searchPlaces } from './geocode';

export type WeatherMode = 'forecast' | 'actual' | 'climate';

export interface HourWeather {
  time: string; // 'HH:MM'
  temp: number;
  code: number;
  rainPct: number;
}

export interface DayWeather {
  date: string;
  mode: WeatherMode;
  /** Mã thời tiết WMO (không có với 'climate') */
  code?: number;
  tMin: number;
  tMax: number;
  /** Khả năng mưa lớn nhất trong ngày, % (chỉ 'forecast') */
  rainPct?: number;
  /** Lượng mưa, mm */
  rainMm?: number;
  /** 'climate': số năm có mưa (≥ 1 mm) trên tổng số năm */
  rainyYears?: number;
  years?: number;
  /** 'climate': thấp nhất / cao nhất từng gặp */
  recordMin?: number;
  recordMax?: number;
  uv?: number;
  gust?: number;
  sunrise?: string;
  sunset?: string;
  elevation?: number;
  /** Chỉ có với hôm nay */
  hourly?: HourWeather[];
}

export interface Point {
  lat: number;
  lng: number;
}

const TZ = 'Asia%2FBangkok'; // cùng múi giờ với Việt Nam
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
const CLIMATE_YEARS = 5;
/** Dự báo xa hơn số ngày này thì ghi là "tham khảo" */
export const RELIABLE_DAYS = 7;

// ---------- Ngày tháng ----------

const DAY = 86_400_000;
const toMs = (iso: string) => Date.parse(iso + 'T00:00:00Z');
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => toIso(toMs(iso) + n * DAY);
const diffDays = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY);
/** Cùng ngày, khác năm. 29/02 thì lùi về 28/02 cho năm không nhuận. */
const shiftYears = (iso: string, n: number) => {
  const out = `${Number(iso.slice(0, 4)) + n}${iso.slice(4)}`;
  return out.endsWith('-02-29') && toIso(toMs(out)) !== out ? out.replace('-02-29', '-02-28') : out;
};
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

/** Ngày cách hôm nay `diff` ngày thì lấy theo kiểu nào, và từ đâu. */
function sourceOf(diff: number): { mode: WeatherMode; api: 'forecast' | 'archive' | 'climate' } {
  if (diff > 15) return { mode: 'climate', api: 'climate' };
  if (diff >= 0) return { mode: 'forecast', api: 'forecast' };
  // API dự báo còn giữ khoảng 90 ngày gần nhất; cũ hơn thì lấy kho lưu trữ
  return { mode: 'actual', api: diff >= -80 ? 'forecast' : 'archive' };
}

// ---------- Gọi API, có lưu tạm ----------

const memory = new Map<string, Promise<OpenMeteo>>();
const STORE_PREFIX = 'weather:';

interface OpenMeteo {
  elevation?: number;
  daily: Record<string, (number | string | null)[]> & { time: string[] };
  hourly?: Record<string, (number | string | null)[]> & { time: string[] };
}

/** Dữ liệu quá khứ ít đổi nên lưu lâu trong máy; dự báo chỉ giữ trong lúc app đang mở. */
function getJson(url: string, keepDays: number): Promise<OpenMeteo> {
  const hit = memory.get(url);
  if (hit) return hit;
  if (keepDays > 0) {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_PREFIX + url) ?? 'null');
      if (saved && saved.until > Date.now()) return Promise.resolve(saved.data);
    } catch {
      /* bỏ qua bản lưu hỏng */
    }
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  const p = fetch(url, { signal: ctrl.signal })
    .then(async (r) => {
      const data = await r.json();
      if (!r.ok || !data?.daily) throw new Error(data?.reason ?? `Open-Meteo ${r.status}`);
      if (keepDays > 0) {
        try {
          localStorage.setItem(STORE_PREFIX + url, JSON.stringify({ until: Date.now() + keepDays * DAY, data }));
        } catch {
          /* hết chỗ thì thôi */
        }
      }
      return data as OpenMeteo;
    })
    .catch((e) => {
      memory.delete(url); // lần sau thử lại
      throw e;
    })
    .finally(() => clearTimeout(timer));
  memory.set(url, p);
  // Dự báo: sau 1 giờ thì lấy lại
  if (keepDays === 0) setTimeout(() => memory.delete(url), 3_600_000);
  return p;
}

const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
const hhmm = (v: unknown) => (typeof v === 'string' ? v.slice(11, 16) : undefined);
const coord = (p: Point) => `latitude=${p.lat.toFixed(3)}&longitude=${p.lng.toFixed(3)}`;

async function fetchForecast(p: Point, start: string, end: string, withHourly: boolean) {
  const daily =
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,wind_gusts_10m_max,sunrise,sunset';
  const hourly = withHourly ? '&hourly=temperature_2m,precipitation_probability,weather_code' : '';
  const url = `${FORECAST}?${coord(p)}&timezone=${TZ}&daily=${daily}${hourly}&start_date=${start}&end_date=${end}`;
  return getJson(url, 0);
}

async function fetchArchive(p: Point, start: string, end: string) {
  const daily = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,sunrise,sunset';
  return getJson(`${ARCHIVE}?${coord(p)}&timezone=${TZ}&daily=${daily}&start_date=${start}&end_date=${end}`, 30);
}

function readDay(data: OpenMeteo, date: string, mode: WeatherMode): DayWeather | undefined {
  const d = data.daily;
  const i = d.time.indexOf(date);
  const tMin = num(d.temperature_2m_min?.[i]);
  const tMax = num(d.temperature_2m_max?.[i]);
  if (i < 0 || tMin === undefined || tMax === undefined) return undefined;
  return {
    date,
    mode,
    code: num(d.weather_code?.[i]),
    tMin,
    tMax,
    rainPct: mode === 'forecast' ? num(d.precipitation_probability_max?.[i]) : undefined,
    rainMm: num(d.precipitation_sum?.[i]),
    uv: mode === 'forecast' ? num(d.uv_index_max?.[i]) : undefined,
    gust: mode === 'forecast' ? num(d.wind_gusts_10m_max?.[i]) : undefined,
    sunrise: hhmm(d.sunrise?.[i]),
    sunset: hhmm(d.sunset?.[i]),
    elevation: data.elevation,
  };
}

function readHourly(data: OpenMeteo, date: string): HourWeather[] {
  const h = data.hourly;
  if (!h) return [];
  const nowHour = Number(new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit' }));
  const out: HourWeather[] = [];
  h.time.forEach((t, i) => {
    const hour = Number(t.slice(11, 13));
    if (!t.startsWith(date) || hour < nowHour || hour % 2 !== 0 || hour > 22) return;
    out.push({
      time: t.slice(11, 16),
      temp: num(h.temperature_2m?.[i]) ?? NaN,
      code: num(h.weather_code?.[i]) ?? 0,
      rainPct: num(h.precipitation_probability?.[i]) ?? 0,
    });
  });
  return out;
}

/** "Thường gặp": trung bình cùng ngày của 5 năm trước. */
function readClimate(data: OpenMeteo, date: string): DayWeather | undefined {
  const mins: number[] = [];
  const maxs: number[] = [];
  let rainy = 0;
  let sunrise: string | undefined;
  let sunset: string | undefined;
  for (let y = 1; y <= CLIMATE_YEARS; y++) {
    const past = readDay(data, shiftYears(date, -y), 'actual');
    if (!past) continue;
    mins.push(past.tMin);
    maxs.push(past.tMax);
    if ((past.rainMm ?? 0) >= 1) rainy++;
    sunrise ??= past.sunrise;
    sunset ??= past.sunset;
  }
  if (!mins.length) return undefined;
  const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  return {
    date,
    mode: 'climate',
    tMin: avg(mins),
    tMax: avg(maxs),
    recordMin: Math.min(...mins),
    recordMax: Math.max(...maxs),
    rainyYears: rainy,
    years: mins.length,
    sunrise,
    sunset,
    elevation: data.elevation,
  };
}

// ---------- Lấy thời tiết cho cả chuyến ----------

export interface DayRequest {
  date: string;
  point: Point;
}

/** Gom các ngày cùng chỗ, cùng nguồn để gọi API ít lần nhất. */
export async function getWeather(days: DayRequest[]): Promise<Map<string, DayWeather>> {
  const now = today();
  const groups = new Map<string, { api: string; point: Point; dates: string[] }>();
  for (const d of days) {
    const { api } = sourceOf(diffDays(now, d.date));
    const key = `${api}|${d.point.lat.toFixed(2)},${d.point.lng.toFixed(2)}`;
    const g = groups.get(key) ?? { api, point: d.point, dates: [] };
    g.dates.push(d.date);
    groups.set(key, g);
  }

  const result = new Map<string, DayWeather>();
  await Promise.all(
    [...groups.values()].map(async (g) => {
      const dates = [...g.dates].sort();
      const start = dates[0];
      const end = dates[dates.length - 1];
      try {
        if (g.api === 'climate') {
          const data = await fetchArchive(g.point, shiftYears(start, -CLIMATE_YEARS), shiftYears(end, -1));
          for (const date of dates) {
            const w = readClimate(data, date);
            if (w) result.set(date, w);
          }
        } else if (g.api === 'archive') {
          const data = await fetchArchive(g.point, start, end);
          for (const date of dates) {
            const w = readDay(data, date, 'actual');
            if (w) result.set(date, w);
          }
        } else {
          const data = await fetchForecast(g.point, start, end, dates.includes(now));
          for (const date of dates) {
            const w = readDay(data, date, date < now ? 'actual' : 'forecast');
            if (!w) continue;
            if (date === now) w.hourly = readHourly(data, date);
            result.set(date, w);
          }
        }
      } catch {
        /* nhóm này lỗi thì để trống, các nhóm khác vẫn hiện */
      }
    }),
  );
  return result;
}

// ---------- Vị trí ----------

export function center(points: Point[]): Point | undefined {
  if (!points.length) return undefined;
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
  };
}

/** Chuyến đi chưa có điểm nào: tìm vị trí theo ô "Điểm đến". Lưu lại để không tìm nhiều lần. */
async function placeOf(destination: string): Promise<Point | undefined> {
  const key = 'geo:' + destination.trim().toLowerCase();
  const saved = localStorage.getItem(key);
  if (saved) return saved === 'none' ? undefined : JSON.parse(saved);
  const [first] = await searchPlaces(destination, undefined, undefined, 1);
  const p = first ? { lat: first.lat, lng: first.lng } : undefined;
  localStorage.setItem(key, p ? JSON.stringify(p) : 'none');
  return p;
}

// ---------- Hook cho giao diện ----------

export interface TripWeather {
  /** Theo thứ tự ngày của chuyến; undefined = không lấy được ngày đó */
  days: (DayWeather | undefined)[];
  loading: boolean;
  /** Không xác định được vị trí để lấy thời tiết */
  noPlace: boolean;
}

/**
 * dayPoints[i] là các điểm của ngày i. Ngày không có điểm thì lấy tâm của cả chuyến,
 * chuyến không có điểm nào thì lấy điểm đến chính (base), không có nữa thì tìm theo ô "Điểm đến".
 */
export function useTripWeather(startDate: string | undefined, dayPoints: Point[][], destination = '', base?: Point): TripWeather {
  const tripCenter = center(dayPoints.flat()) ?? (base ? { lat: base.lat, lng: base.lng } : undefined);
  const key =
    startDate +
    '|' +
    destination +
    '|' +
    (base ? `${base.lat.toFixed(2)},${base.lng.toFixed(2)}` : '') +
    '|' +
    dayPoints.map((pts) => center(pts) ?? tripCenter).map((p) => (p ? `${p.lat.toFixed(2)},${p.lng.toFixed(2)}` : '-')).join(';');
  const [state, setState] = useState<{ key: string; days: (DayWeather | undefined)[]; noPlace: boolean }>();

  useEffect(() => {
    if (!startDate || !dayPoints.length) return;
    let alive = true;
    (async () => {
      const fallback = tripCenter ?? (destination.trim() ? await placeOf(destination).catch(() => undefined) : undefined);
      const requests: DayRequest[] = [];
      dayPoints.forEach((pts, i) => {
        const point = center(pts) ?? fallback;
        if (point) requests.push({ date: addDays(startDate, i), point });
      });
      if (!requests.length) {
        if (alive) setState({ key, days: [], noPlace: true });
        return;
      }
      const map = await getWeather(requests);
      if (alive) setState({ key, days: dayPoints.map((_, i) => map.get(addDays(startDate, i))), noPlace: false });
    })();
    return () => {
      alive = false;
    };
    // các giá trị khác đã nằm trong key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (state?.key !== key) return { days: [], loading: true, noPlace: false };
  return { days: state.days, loading: false, noPlace: state.noPlace };
}

// ---------- Hiển thị ----------

/** Mã WMO → biểu tượng và chữ */
export function describe(code: number | undefined): { icon: string; text: string } {
  if (code === undefined) return { icon: '🌡️', text: '' };
  if (code === 0) return { icon: '☀️', text: 'Trời quang' };
  if (code === 1) return { icon: '🌤️', text: 'Ít mây' };
  if (code === 2) return { icon: '⛅', text: 'Có mây' };
  if (code === 3) return { icon: '☁️', text: 'Nhiều mây' };
  if (code === 45 || code === 48) return { icon: '🌫️', text: 'Sương mù' };
  if (code >= 51 && code <= 57) return { icon: '🌦️', text: 'Mưa phùn' };
  if (code === 61) return { icon: '🌧️', text: 'Mưa nhỏ' };
  if (code === 63 || code === 66) return { icon: '🌧️', text: 'Mưa vừa' };
  if (code === 65 || code === 67) return { icon: '🌧️', text: 'Mưa to' };
  if (code >= 71 && code <= 77) return { icon: '🌨️', text: 'Tuyết, mưa tuyết' };
  if (code >= 80 && code <= 82) return { icon: '🌦️', text: 'Mưa rào' };
  if (code === 85 || code === 86) return { icon: '🌨️', text: 'Mưa tuyết' };
  if (code === 95) return { icon: '⛈️', text: 'Dông' };
  if (code === 96 || code === 99) return { icon: '⛈️', text: 'Dông, mưa đá' };
  return { icon: '🌡️', text: '' };
}

/** Biểu tượng của một ngày, kể cả ngày "thường gặp" (không có mã thời tiết). */
export function iconOf(w: DayWeather): string {
  if (w.mode !== 'climate') return describe(w.code).icon;
  const share = (w.rainyYears ?? 0) / (w.years || 1);
  return share >= 0.5 ? '🌦️' : share > 0 ? '⛅' : '🌤️';
}

export function textOf(w: DayWeather): string {
  if (w.mode !== 'climate') return describe(w.code).text;
  if (!w.rainyYears) return `Ít mưa (${w.years} năm qua không mưa)`;
  return `${w.rainyYears}/${w.years} năm qua có mưa`;
}

export const deg = (t: number) => `${Math.round(t)}°`;
export const range = (w: DayWeather) => `${Math.round(w.tMin)}–${deg(w.tMax)}`;

/** Lưu ý tự động từ thời tiết. Ngày đã qua thì không cần nhắc. */
export function warningsOf(w: DayWeather): string[] {
  if (w.mode === 'actual') return [];
  const out: string[] = [];
  const climateRain = w.mode === 'climate' && (w.rainyYears ?? 0) * 2 >= (w.years ?? 1) && (w.rainyYears ?? 0) > 0;
  const code = w.code ?? -1;
  if ((w.rainPct ?? 0) >= 60 || climateRain || (code >= 61 && code <= 67) || code >= 80) {
    out.push('Có thể mưa: mang áo mưa, đường trơn nên đi chậm.');
  }
  if (code >= 95) out.push('Có dông: tránh đứng ngoài trời, trên đỉnh đồi hay dưới cây cao.');
  if (code === 45 || code === 48) out.push('Sương mù: đi xe chậm, bật đèn.');
  const min = w.mode === 'climate' ? (w.recordMin ?? w.tMin) : w.tMin;
  if (min <= 3 && (w.elevation ?? 0) >= 600) out.push(`Có thể có băng giá (thấp nhất ${deg(min)}C): mặc thật ấm.`);
  else if (w.tMin < 10) out.push(`Rét, thấp nhất khoảng ${deg(w.tMin)}C: mặc áo giữ nhiệt.`);
  else if (w.tMin < 15) out.push(`Se lạnh buổi sáng và tối (${deg(w.tMin)}C): mang áo khoác.`);
  if (w.tMax >= 35) out.push(`Nắng nóng ${deg(w.tMax)}C: uống đủ nước, tránh ra ngoài buổi trưa.`);
  if ((w.uv ?? 0) >= 8) out.push(`Nắng gắt (UV ${Math.round(w.uv!)}): kem chống nắng, mũ, kính.`);
  if ((w.gust ?? 0) >= 50) out.push(`Gió giật mạnh ${Math.round(w.gust!)} km/h: hạn chế đi tàu, thuyền ra đảo.`);
  return out;
}

/** Tóm tắt cả chuyến: "8–19°C · ít mưa" */
export function summaryOf(days: (DayWeather | undefined)[]): string | undefined {
  const known = days.filter((d): d is DayWeather => !!d);
  if (!known.length) return undefined;
  const min = Math.min(...known.map((d) => d.tMin));
  const max = Math.max(...known.map((d) => d.tMax));
  const rainy = known.filter(
    (d) => (d.rainPct ?? 0) >= 60 || (d.rainMm ?? 0) >= 1 || (d.mode === 'climate' && (d.rainyYears ?? 0) * 2 >= (d.years ?? 1) && (d.rainyYears ?? 0) > 0),
  ).length;
  const past = known.every((d) => d.mode === 'actual');
  const rain = past
    ? rainy === 0 ? 'không mưa' : rainy === known.length ? 'mưa cả chuyến' : `${rainy} ngày mưa`
    : rainy === 0 ? 'ít mưa' : rainy === known.length ? 'hay mưa' : `${rainy} ngày có thể mưa`;
  const approx = known.some((d) => d.mode === 'climate') ? '~' : '';
  return `${approx}${Math.round(min)}–${deg(max)}C · ${rain}`;
}

/** Số ngày từ hôm nay tới `date` (âm = đã qua). */
export const daysFromToday = (date: string) => diffDays(today(), date);
