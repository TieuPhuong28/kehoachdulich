import { useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import type { Stop, Wish } from '../data/db';
import { weekdayDate } from '../data/repo';
import { dayColor } from './MapView';
import { KIND_INFO } from './WishList';

const ACH_ICON: Record<Wish['kind'], string> = { place: '🏆', food: '🍜', checkin: '📸' };

function stopIcon(label: string, color: string) {
  return L.divIcon({
    className: '',
    html: `<div class="pin small" style="background:${color}">${label}</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

// Huy hiệu lệch lên góc trên bên phải để không che số của điểm
const achIcon = (emoji: string) =>
  L.divIcon({ className: '', html: `<div class="pin gold">${emoji}</div>`, iconSize: [28, 28], iconAnchor: [2, 30] });
const missIcon = L.divIcon({ className: '', html: '<div class="pin miss">?</div>', iconSize: [24, 24], iconAnchor: [12, 12] });

export interface Placed {
  wish: Wish;
  lat: number;
  lng: number;
}

/** Bản đồ cả chuyến: đường đi từng ngày, huy hiệu thành tựu, dấu "?" cho chỗ chưa tới. */
export default function SummaryMap({ days, achieved, missed }: { days: Stop[][]; achieved: Placed[]; missed: Placed[] }) {
  const all: [number, number][] = [
    ...days.flat().map((s) => [s.lat, s.lng] as [number, number]),
    ...achieved.map((a) => [a.lat, a.lng] as [number, number]),
    ...missed.map((a) => [a.lat, a.lng] as [number, number]),
  ];
  return (
    <MapContainer center={[16, 106]} zoom={5} className="map summary-map" zoomControl={false}>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        maxZoom={19}
      />
      {days.map((stops, d) => (
        <Polyline
          key={`line-${d}`}
          positions={stops.map((s) => [s.lat, s.lng] as [number, number])}
          pathOptions={{ color: dayColor(d), weight: 3, dashArray: '6 6' }}
        />
      ))}
      {days.map((stops, d) =>
        stops.map((s, i) => (
          <Marker key={s.id} position={[s.lat, s.lng]} icon={stopIcon(String(i + 1), dayColor(d))}>
            <Popup>
              <b>{s.name}</b>
              <br />
              Ngày {d + 1}
            </Popup>
          </Marker>
        )),
      )}
      {missed.map((m) => (
        <Marker key={`miss-${m.wish.id}`} position={[m.lat, m.lng]} icon={missIcon}>
          <Popup>
            <b>{m.wish.name}</b>
            <br />
            Chưa tới · để dành lần sau
          </Popup>
        </Marker>
      ))}
      {achieved.map((a) => (
        <Marker key={`ach-${a.wish.id}`} position={[a.lat, a.lng]} icon={achIcon(ACH_ICON[a.wish.kind])} zIndexOffset={1000}>
          <Popup>
            <b>
              {KIND_INFO[a.wish.kind].done}: {a.wish.name}
            </b>
            {a.wish.doneAt && (
              <>
                <br />
                {weekdayDate(a.wish.doneAt)}
              </>
            )}
            {a.wish.doneNote && (
              <>
                <br />"{a.wish.doneNote}"
              </>
            )}
          </Popup>
        </Marker>
      ))}
      <Fit points={all} />
    </MapContainer>
  );
}

function Fit({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((p) => p.join()).join(';');
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) map.setView(points[0], 14);
    else map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}
