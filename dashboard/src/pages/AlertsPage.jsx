import { useState } from 'react';
import { Link } from 'react-router';
import { MANAGERS } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { useAlerts } from '../hooks/queries';
import { useUpdateAlert } from '../hooks/mutations';
import { fmtDateTime, fmtPct, timeAgo, titleCase } from '../lib/format';
import { Badge, Button, Card, DataTable, PageHeader, QueryState } from '../components/ui';

const TABS = [
  { value: 'open', label: 'Open' },
  { value: 'new', label: 'New' },
  { value: 'escalated', label: 'Escalated' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'closed', label: 'Closed' },
  { value: '', label: 'All' },
];

// Which actions make sense from each status.
const NEXT_ACTIONS = {
  new: ['acknowledged', 'escalated', 'closed'],
  escalated: ['acknowledged', 'closed'],
  acknowledged: ['escalated', 'closed'],
  closed: [],
};
const ACTION_STYLE = { acknowledged: ['Acknowledge', 'primary'], escalated: ['Escalate', 'warning'], closed: ['Close', 'secondary'] };

function AlertActions({ alert }) {
  const update = useUpdateAlert();
  return (
    <div className="flex gap-1">
      {NEXT_ACTIONS[alert.status].map((status) => {
        const [label, variant] = ACTION_STYLE[status];
        return (
          <Button key={status} size="sm" variant={variant}
            loading={update.isPending && update.variables?.status === status && update.variables?.id === alert.id}
            onClick={() => update.mutate({ id: alert.id, status })}>
            {label}
          </Button>
        );
      })}
    </div>
  );
}

export default function AlertsPage() {
  const [status, setStatus] = useState('open');
  const { hasRole } = useAuth();
  const query = useAlerts({ status });
  const canAct = hasRole(...MANAGERS);

  const columns = [
    { key: 'id', header: '#', render: (a) => <span className="text-slate-500">{a.id}</span> },
    { key: 'severity', header: 'Severity', render: (a) => <Badge value={a.severity} /> },
    {
      key: 'inspection_ref', header: 'Inspection',
      render: (a) => <Link className="font-medium text-accent hover:underline" to={`/inspections/${a.inspection_id}`}>{a.inspection_ref}</Link>,
    },
    { key: 'item_category', header: 'Item', render: (a) => titleCase(a.item_category) },
    { key: 'station_name', header: 'Station', className: 'hidden md:table-cell' },
    { key: 'confidence', header: 'Confidence', render: (a) => fmtPct(a.confidence) },
    { key: 'created_at', header: 'Raised', render: (a) => <span title={fmtDateTime(a.created_at)}>{timeAgo(a.created_at)}</span> },
    {
      key: 'status', header: 'Status',
      render: (a) => (
        <div className="flex flex-col gap-0.5">
          <Badge value={a.status} />
          {a.acknowledged_by_name && <span className="text-[11px] text-slate-400">by {a.acknowledged_by_name}</span>}
        </div>
      ),
    },
    ...(canAct ? [{ key: 'actions', header: '', render: (a) => <AlertActions alert={a} /> }] : []),
  ];

  return (
    <>
      <PageHeader title="Alerts" subtitle="Raised automatically when the model flags an item as suspicious. New alerts pop up live." />
      <div className="mb-4 flex flex-wrap gap-1 rounded-lg bg-white p-1 shadow-sm ring-1 ring-slate-200">
        {TABS.map((t) => (
          <button key={t.label} type="button" onClick={() => setStatus(t.value)}
            className={`rounded-md px-3 py-1.5 text-sm ${status === t.value ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {t.label}
          </button>
        ))}
      </div>
      <Card padded={false}>
        <QueryState query={query} empty={query.data?.length === 0 && 'No alerts in this view'}>
          <DataTable columns={columns} rows={query.data || []} dimmed={query.isPlaceholderData} />
        </QueryState>
      </Card>
    </>
  );
}
