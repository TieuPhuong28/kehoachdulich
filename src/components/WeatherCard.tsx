import {
  daysFromToday,
  deg,
  describe,
  iconOf,
  range,
  RELIABLE_DAYS,
  textOf,
  warningsOf,
  type DayWeather,
} from '../lib/weather';

const MODE_LABEL = {
  forecast: 'Dự báo',
  actual: 'Thời tiết thực tế',
  climate: 'Thường gặp',
} as const;

/** Thẻ thời tiết của một ngày, kèm lưu ý tự động. */
export default function WeatherCard({ weather, loading, noPlace }: { weather?: DayWeather; loading: boolean; noPlace: boolean }) {
  if (loading) return <div className="weather muted small">Đang lấy thời tiết…</div>;
  if (noPlace) {
    return <div className="weather muted small">Thêm điểm đến hoặc một địa điểm để xem thời tiết.</div>;
  }
  if (!weather) return <div className="weather muted small">Chưa lấy được thời tiết của ngày này.</div>;

  const w = weather;
  const ahead = daysFromToday(w.date);
  const isToday = ahead === 0;
  const note =
    w.mode === 'climate'
      ? `Trung bình cùng ngày của ${w.years} năm trước, chỉ để tham khảo. Từng gặp ${deg(w.recordMin!)}–${deg(w.recordMax!)}C. Dự báo có khi còn 15 ngày.`
      : w.mode === 'forecast' && ahead > RELIABLE_DAYS
        ? 'Dự báo xa, chỉ để tham khảo. Xem lại khi gần ngày đi.'
        : undefined;
  const warnings = warningsOf(w);

  return (
    <section className={`weather ${w.mode}`} aria-label="Thời tiết">
      <div className="weather-main">
        <span className="weather-icon" aria-hidden>
          {iconOf(w)}
        </span>
        <div className="weather-text">
          <span className="weather-label">
            {isToday ? 'Hôm nay' : MODE_LABEL[w.mode]}
            {w.mode === 'climate' && ' · các năm trước'}
          </span>
          <strong>
            {w.mode === 'climate' && '~'}
            {range(w)}C
            {w.rainPct !== undefined && <span className="rain"> · 💧 {w.rainPct}%</span>}
            {w.mode === 'actual' && (w.rainMm ?? 0) >= 1 && <span className="rain"> · 💧 {Math.round(w.rainMm!)} mm</span>}
          </strong>
          <span className="muted small">{textOf(w)}</span>
        </div>
        {(w.sunrise || w.sunset) && (
          <div className="sun small muted">
            {w.sunrise && <span>🌅 {w.sunrise}</span>}
            {w.sunset && <span>🌇 {w.sunset}</span>}
          </div>
        )}
      </div>

      {isToday && !!w.hourly?.length && (
        <ol className="hours" aria-label="Theo giờ">
          {w.hourly.map((h) => (
            <li key={h.time}>
              <span className="muted">{h.time}</span>
              <span aria-label={describe(h.code).text}>{describe(h.code).icon}</span>
              <b>{deg(h.temp)}</b>
              {h.rainPct >= 20 && <span className="rain">{h.rainPct}%</span>}
            </li>
          ))}
        </ol>
      )}

      {warnings.length > 0 && (
        <ul className="weather-warn">
          {warnings.map((t) => (
            <li key={t}>⚠ {t}</li>
          ))}
        </ul>
      )}
      {note && <p className="weather-note">{note}</p>}
    </section>
  );
}

/** Dòng nhỏ trên nút chọn ngày: "☁️ 9–16°" */
export function DayChip({ weather }: { weather?: DayWeather }) {
  if (!weather) return null;
  return (
    <span className="day-weather">
      {iconOf(weather)} {weather.mode === 'climate' && '~'}
      {range(weather)}
    </span>
  );
}
