import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART_COLORS, SENSORS } from '../../config/constants';
import { fmtTime } from '../../lib/format';
import { EmptyState } from '../ui';

const GAS = SENSORS.filter((s) => s.key.startsWith('mq'));

// Gas sensor values over time for one inspection (or the live stream of a device).
export default function ReadingsChart({ readings, height = 280, animate = true }) {
  if (!readings?.length) {
    return <EmptyState title="No readings yet" hint="Readings appear here as the device sends them." />;
  }
  const data = readings.map((r) => ({ ...r, t: fmtTime(r.recorded_at) }));
  return (
    <div style={{ height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="t" tick={{ fontSize: 11 }} minTickGap={24} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {GAS.map((s) => (
            <Line
              key={s.key}
              dataKey={s.key}
              name={s.label}
              stroke={CHART_COLORS.sensors[s.key]}
              strokeWidth={2}
              dot={false}
              isAnimationActive={animate}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
