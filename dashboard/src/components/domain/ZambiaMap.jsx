// Leaflet map of Zambia. Uses circle markers (no image files), so it works with any bundler.
// Map tiles come from OpenStreetMap and need internet; markers still render offline.
import 'leaflet/dist/leaflet.css';
import { Link } from 'react-router';
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip } from 'react-leaflet';
import { fmtDateTime, fmtPct, titleCase } from '../../lib/format';

const ZAMBIA_CENTER = [-13.5, 27.8];
const COLOR = { suspicious: '#dc2626', normal: '#16a34a', pending: '#d97706' };

// Small random offset so many inspections at one station do not hide each other.
const jitter = (id, axis) => (((id * (axis ? 9301 : 4973)) % 1000) / 1000 - 0.5) * 0.04;

export default function ZambiaMap({ stations = [], points = [], height = 560, zoom = 6, center = ZAMBIA_CENTER }) {
  return (
    <div style={{ height }}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {stations.filter((s) => s.latitude != null).map((s) => (
          <CircleMarker key={`s${s.id}`} center={[s.latitude, s.longitude]} radius={11}
            pathOptions={{ color: '#0f1f3d', weight: 3, fillColor: '#2563eb', fillOpacity: 0.9 }}>
            <Tooltip direction="top" offset={[0, -8]}>{s.name}</Tooltip>
            <Popup>
              <strong>{s.name}</strong><br />
              {titleCase(s.station_type)} · {s.province}<br />
              {s.inspections ?? 0} inspections
            </Popup>
          </CircleMarker>
        ))}
        {points.map((p) => {
          const label = p.label || 'pending';
          return (
            <CircleMarker key={`i${p.id}`} center={[p.latitude + jitter(p.id, 0), p.longitude + jitter(p.id, 1)]} radius={6}
              pathOptions={{ color: '#fff', weight: 1, fillColor: COLOR[label], fillOpacity: 0.85 }}>
              <Popup>
                <strong>{p.inspection_ref}</strong><br />
                {titleCase(p.item_category)} · {p.station_name || 'No station'}<br />
                Verdict: <strong style={{ color: COLOR[label] }}>{titleCase(label)}</strong>
                {p.confidence != null && ` (${fmtPct(p.confidence)})`}<br />
                {fmtDateTime(p.started_at)}<br />
                <Link to={`/inspections/${p.id}`}>Open inspection →</Link>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
