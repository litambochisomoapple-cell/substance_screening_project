import { Link } from 'react-router';
import { Bell, Cpu, FlaskConical, ScanSearch, ShieldAlert } from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { useStats } from '../hooks/queries';
import { CHART_COLORS } from '../config/constants';
import { fillDays, fmtDay, fmtPct, timeAgo, titleCase } from '../lib/format';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Spinner, StatCard } from '../components/ui';

function TrendChart({ rows }) {
  const data = fillDays(rows, 30).map((r) => ({ ...r, label: fmtDay(r.day) }));
  return (
    <div className="h-72">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={20} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Area type="monotone" dataKey="normal" name="Normal" stackId="1" stroke={CHART_COLORS.normal} fill={CHART_COLORS.normal} fillOpacity={0.25} />
          <Area type="monotone" dataKey="suspicious" name="Suspicious" stackId="1" stroke={CHART_COLORS.suspicious} fill={CHART_COLORS.suspicious} fillOpacity={0.35} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function CategoryChart({ rows }) {
  if (!rows.length) return <EmptyState title="No inspections yet" />;
  const data = rows.map((r) => ({ name: titleCase(r.item_category), value: r.n }));
  return (
    <div className="h-72">
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
            {data.map((d, i) => <Cell key={d.name} fill={CHART_COLORS.categories[i % CHART_COLORS.categories.length]} />)}
          </Pie>
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

function StationChart({ rows }) {
  return (
    <div className="h-64">
      <ResponsiveContainer>
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
          <YAxis type="category" dataKey="station" tick={{ fontSize: 11 }} width={140} />
          <Tooltip />
          <Bar dataKey="total" name="Inspections" fill={CHART_COLORS.total} radius={[0, 4, 4, 0]} />
          <Bar dataKey="suspicious" name="Suspicious" fill={CHART_COLORS.suspicious} radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function OverviewPage() {
  const stats = useStats();
  if (stats.isPending) return <Spinner />;
  if (stats.isError) return <ErrorState error={stats.error} onRetry={stats.refetch} />;
  const s = stats.data;

  return (
    <>
      <PageHeader title="Overview" subtitle={`Updated ${timeAgo(s.generated_at)} · refreshes automatically when new results arrive`} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Inspections today" value={s.inspections_today} icon={ScanSearch} tone="blue" hint={`${s.total_inspections} in total`} />
        <StatCard label="Suspicious today" value={s.suspicious_today} icon={ShieldAlert} tone="red"
          hint={s.inspections_today ? `${fmtPct(s.suspicious_today / s.inspections_today, 0)} of today's items` : 'none yet'} />
        <StatCard label="Open alerts" value={s.open_alerts} icon={Bell} tone="amber" hint={`${s.awaiting_lab} suspicious items awaiting lab`} />
        <StatCard label="Devices online" value={s.devices_online} icon={Cpu} tone="green" hint={`${s.in_progress} inspection(s) running`} />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card title="Inspections — last 30 days" className="lg:col-span-2"><TrendChart rows={s.inspections_per_day} /></Card>
        <Card title="By item category"><CategoryChart rows={s.inspections_per_category} /></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="By station"><StationChart rows={s.inspections_per_station} /></Card>
        <Card title="Recent alerts" actions={<Link to="/alerts" className="text-sm text-accent hover:underline">View all</Link>} padded={false}>
          {s.recent_alerts.length ? (
            <ul className="divide-y divide-slate-100">
              {s.recent_alerts.map((a) => (
                <li key={a.id}>
                  <Link to={`/inspections/${a.inspection_id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                    <FlaskConical className="size-4 text-slate-400" />
                    <span className="font-medium text-slate-700">{a.inspection_ref}</span>
                    <Badge value={a.severity} />
                    <Badge value={a.status} />
                    <span className="ml-auto text-xs text-slate-500">{timeAgo(a.created_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No alerts" hint="Suspicious verdicts raise alerts here." />}
        </Card>
      </div>
    </>
  );
}
