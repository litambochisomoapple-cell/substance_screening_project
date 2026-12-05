import { useNavigate, useSearchParams } from 'react-router';
import { RotateCcw } from 'lucide-react';
import { CATEGORIES } from '../config/constants';
import { useInspections, usePrefetchInspection, useStations } from '../hooks/queries';
import { fmtDateTime, fmtPct, titleCase } from '../lib/format';
import { Badge, Button, Card, DataTable, Field, Input, PageHeader, Pagination, QueryState, Select } from '../components/ui';

const FILTER_KEYS = ['q', 'status', 'label', 'category', 'station_id', 'from', 'to'];

const columns = [
  { key: 'inspection_ref', header: 'Reference', render: (r) => <span className="font-medium text-slate-800">{r.inspection_ref}</span> },
  { key: 'started_at', header: 'Started', render: (r) => <span className="whitespace-nowrap">{fmtDateTime(r.started_at)}</span> },
  { key: 'item_category', header: 'Category', render: (r) => titleCase(r.item_category) },
  { key: 'station_name', header: 'Station', className: 'hidden md:table-cell' },
  { key: 'officer_name', header: 'Officer', className: 'hidden lg:table-cell' },
  { key: 'status', header: 'Status', render: (r) => <Badge value={r.status} /> },
  {
    key: 'label', header: 'Verdict',
    render: (r) => (r.label ? <Badge value={r.label}>{`${titleCase(r.label)} · ${fmtPct(r.confidence, 0)}`}</Badge> : <Badge value="pending" />),
  },
  { key: 'lab_outcome', header: 'Lab', render: (r) => (r.lab_outcome ? <Badge value={r.lab_outcome} /> : <span className="text-slate-400">—</span>) },
];

export default function InspectionsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const stations = useStations();
  const prefetch = usePrefetchInspection();

  // Filters live in the URL, so a filtered view can be bookmarked and "Back" restores it.
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) || '']));
  const page = Number(params.get('page')) || 1;
  const query = useInspections({ ...filters, page, pageSize: 20 });

  const update = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader title="Inspections" subtitle="Every screening session. Click a row to open its full record." />

      <Card className="mb-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <Field label="Search"><Input value={filters.q} placeholder="Ref or description" onChange={(e) => update('q', e.target.value)} /></Field>
          <Field label="Verdict"><Select value={filters.label} onChange={(e) => update('label', e.target.value)} options={['suspicious', 'normal', 'pending']} placeholder="All" /></Field>
          <Field label="Status"><Select value={filters.status} onChange={(e) => update('status', e.target.value)} options={['in_progress', 'completed', 'cancelled']} placeholder="All" /></Field>
          <Field label="Category"><Select value={filters.category} onChange={(e) => update('category', e.target.value)} options={CATEGORIES} placeholder="All" /></Field>
          <Field label="Station">
            <Select value={filters.station_id} onChange={(e) => update('station_id', e.target.value)} placeholder="All"
              options={(stations.data || []).map((s) => ({ value: String(s.id), label: s.name }))} />
          </Field>
          <Field label="From"><Input type="date" value={filters.from} onChange={(e) => update('from', e.target.value)} /></Field>
          <Field label="To"><Input type="date" value={filters.to} onChange={(e) => update('to', e.target.value)} /></Field>
        </div>
        {FILTER_KEYS.some((k) => filters[k]) && (
          <Button variant="ghost" size="sm" icon={RotateCcw} className="mt-3" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>
        )}
      </Card>

      <Card padded={false}>
        <QueryState query={query} empty={query.data?.total === 0 && 'No inspections match these filters'}>
          <DataTable
            columns={columns}
            rows={query.data?.data || []}
            dimmed={query.isPlaceholderData}
            onRowClick={(r) => navigate(`/inspections/${r.id}`)}
            onRowHover={(r) => prefetch(r.id)}
          />
          <Pagination page={page} pageSize={20} total={query.data?.total || 0} onPage={(p) => update('page', String(p))} />
        </QueryState>
      </Card>
    </>
  );
}
