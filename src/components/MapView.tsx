import { useEffect, useState, useSyncExternalStore } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import type { Stop } from '../data/db';

// Mỗi ngày một màu
// Màu từng ngày theo họ màu Dotted Detour (DESIGN.md), đủ đậm để chữ trắng đọc được
export const DAY_COLORS = ['#4a86a8', '#c5584f', '#3f8c7a', '#9c6b12', '#2e5f7e', '#8c6ba8', '#5e7480'];
export const dayColor = (day: number) => DAY_COLORS[day % DAY_COLORS.length];

const VIETNAM_CENTER: [number, number] = [16.0, 106.0];

function numberIcon(n: number, color: string, active: boolean) {
  return L.divIcon({
    className: '',
    html: `<div class="pin${active ? ' active' : ''}" style="background:${color}">${n}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

const baseIcon = L.divIcon({ className: '', html: '<div class="pin base">🏠</div>', iconSize: [30, 30], iconAnchor: [15, 15] });
const pickIcon = L.divIcon({ className: '', html: '<div class="pin pick">+</div>', iconSize: [28, 28], iconAnchor: [14, 14] });

interface Props {
  stops: Stop[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  /** Khi có, chạm lên bản đồ sẽ gọi hàm này (chế độ chọn điểm). */
  onPick?: (lat: number, lng: number) => void;
  picked?: { lat: number; lng: number };
  /** 🏠 Nơi ở (điểm đến chính, hoặc nơi ở đêm trước / đêm nay của ngày đang xem) */
  bases?: { lat: number; lng: number; name: string }[];
  /** Có thì hiện nút ✕ Ẩn bản đồ */
  onHide?: () => void;
}

// Điện thoại (bản đồ nằm trên danh sách): bản đồ thu gọn, không kéo được để cuộn trang cho dễ
const NARROW = '(max-width: 899px)';
function useNarrow() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(NARROW);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(NARROW).matches,
  );
}

export default function MapView({ stops, selectedId, onSelect, onPick, picked, bases = [], onHide }: Props) {
  const narrow = useNarrow();
  const [expanded, setExpanded] = useState(false);
  const picking = !!onPick;
  const active = !narrow || expanded || picking;
  const cls = ['map', picking && 'picking', narrow && (expanded || picking ? 'expanded' : 'compact')].filter(Boolean).join(' ');

  return (
    <MapContainer center={VIETNAM_CENTER} zoom={5} className={cls} zoomControl={false}>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        maxZoom={19}
      />
      {/* Mỗi ngày một đường, một màu (xem cả chuyến thì có nhiều ngày) */}
      {[...new Set(stops.map((s) => s.day))].map((d) => (
        <Polyline
          key={d}
          positions={stops.filter((s) => s.day === d).map((s) => [s.lat, s.lng] as [number, number])}
          pathOptions={{ color: dayColor(d), weight: 4, dashArray: '0.1 10', lineCap: 'round' }}
        />
      ))}
      {stops.map((s) => (
        <Marker
          key={s.id}
          position={[s.lat, s.lng]}
          icon={numberIcon(stops.filter((x) => x.day === s.day).indexOf(s) + 1, dayColor(s.day), s.id === selectedId)}
          eventHandlers={{ click: () => onSelect?.(s.id) }}
        >
          <Tooltip direction="top" offset={[0, -12]}>
            {s.name}
          </Tooltip>
        </Marker>
      ))}
      {bases.map((b) => (
        <Marker key={`${b.lat},${b.lng}`} position={[b.lat, b.lng]} icon={baseIcon} zIndexOffset={-100}>
          <Tooltip direction="top" offset={[0, -14]}>
            {b.name}
          </Tooltip>
        </Marker>
      ))}
      {picked && <Marker position={[picked.lat, picked.lng]} icon={pickIcon} />}
      <FitBounds stops={stops} bases={bases} />
      <FlyTo stops={stops} selectedId={selectedId} picked={picked} />
      {onPick && <ClickHandler onPick={onPick} />}
      <Interaction active={active} />
      <ClassSync className={cls} />
      <AutoResize />
      {!picking && (narrow || onHide) && (
        <div className="map-btns" onMouseDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
          {narrow && <MapButton onClick={() => setExpanded((v) => !v)}>{expanded ? '⤡ Thu nhỏ' : '⤢ Mở rộng'}</MapButton>}
          {onHide && <MapButton onClick={onHide}>✕ Ẩn</MapButton>}
        </div>
      )}
    </MapContainer>
  );
}

/** Thu phóng vừa các điểm khi danh sách điểm (ngày) thay đổi. */
function FitBounds({ stops, bases }: { stops: Stop[]; bases: { lat: number; lng: number }[] }) {
  const map = useMap();
  const key = stops.map((s) => s.id).join() + '|' + bases.map((b) => `${b.lat},${b.lng}`).join();
  useEffect(() => {
    // Vừa cả các điểm và nơi ở (đi từ nơi ở, về nơi ở). Ngày chưa có điểm: xem quanh nơi ở
    const points = [...stops, ...bases].map((p) => [p.lat, p.lng] as [number, number]);
    if (points.length === 0) return;
    if (points.length === 1) map.setView(points[0], stops.length ? 15 : 13);
    else map.fitBounds(L.latLngBounds(points), { padding: [32, 32], maxZoom: 16 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

function FlyTo({ stops, selectedId, picked }: { stops: Stop[]; selectedId?: string; picked?: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    const s = stops.find((x) => x.id === selectedId);
    if (s) map.panTo([s.lat, s.lng]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, map]);
  useEffect(() => {
    if (picked) map.setView([picked.lat, picked.lng], Math.max(map.getZoom(), 15));
  }, [picked, map]);
  return null;
}

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

/** Bật/tắt kéo, thu phóng bản đồ */
function Interaction({ active }: { active: boolean }) {
  const map = useMap();
  useEffect(() => {
    const handlers = [map.dragging, map.touchZoom, map.scrollWheelZoom, map.doubleClickZoom, map.boxZoom, map.keyboard];
    handlers.forEach((h) => (active ? h.enable() : h.disable()));
  }, [active, map]);
  return null;
}

/** Vẽ lại bản đồ khi khung đổi kích thước (đổi bố cục, mở rộng, xoay máy) */
function AutoResize() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}

// Không dùng L.DomEvent.disableClickPropagation: nó chặn luôn onClick của React.
// Nút chỉ hiện khi không ở chế độ chạm chọn điểm, nên bấm nút không thêm điểm nhầm.
function MapButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" className="map-btn" onClick={onClick} onMouseDown={(e) => e.stopPropagation()}>
      {children}
    </button>
  );
}

/** MapContainer chỉ đọc className lúc tạo bản đồ: tự cập nhật class khi đổi chế độ */
function ClassSync({ className }: { className: string }) {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const keep = [...el.classList].filter((c) => c.startsWith('leaflet-'));
    el.className = [...keep, className].join(' ');
  }, [className, map]);
  return null;
}
