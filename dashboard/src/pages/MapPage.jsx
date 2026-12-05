import { useMemo, useState } from 'react';
import { useMapPoints, useStations } from '../hooks/queries';
import ZambiaMap from '../components/domain/ZambiaMap';
import { Card, PageHeader, QueryState } from '../components/ui';

const LEGEND = [
  { key: 'station', label: 'Station', color: '#2563eb' },
  { key: 'suspicious', label: 'Suspicious', color: '#dc2626' },
  { key: 'normal', label: 'Normal', color: '#16a34a' },
  { key: 'pending', label: 'Pending', color: '#d97706' },
];

export default function MapPage() {
  const stations = useStations();
  const points = useMapPoints();
  const [hidden, setHidden] = useState(new Set());

  const visible = useMemo(
    () => (points.data || []).filter((p) => !hidden.has(p.label || 'pending')),
    [points.data, hidden],
  );
  const toggle = (key) => setHidden((h) => {
    const n = new Set(h);
    if (n.has(key)) n.delete(key); else n.add(key);
    return n;
  });

  return (
    <>
      <PageHeader title="Map" subtitle="Stations and the latest 400 inspections, coloured by verdict. Click a marker for details." />
      <Card padded={false}>
        <div className="flex flex-wrap gap-2 border-b border-slate-100 px-4 py-3">
          {LEGEND.map((l) => (
            <button key={l.key} type="button" onClick={() => toggle(l.key)}
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs ring-1 ring-slate-200 ${hidden.has(l.key) ? 'opacity-40' : ''}`}>
              <span className="size-2.5 rounded-full" style={{ background: l.color }} /> {l.label}
            </button>
          ))}
          <span className="ml-auto self-center text-xs text-slate-500">{visible.length} inspections shown</span>
        </div>
        <div className="p-2">
          <QueryState query={stations}>
            <ZambiaMap stations={hidden.has('station') ? [] : stations.data} points={visible} height={600} />
          </QueryState>
        </div>
      </Card>
    </>
  );
}
