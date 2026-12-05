import { useState } from 'react';
import { useAuditLog } from '../hooks/queries';
import { fmtDateTime, titleCase } from '../lib/format';
import { Badge, Card, DataTable, PageHeader, Pagination, QueryState } from '../components/ui';

const columns = [
  { key: 'created_at', header: 'When', render: (a) => <span className="whitespace-nowrap">{fmtDateTime(a.created_at)}</span> },
  { key: 'user_name', header: 'User', render: (a) => <span>{a.user_name || 'system'} {a.user_role && <Badge value={a.user_role} />}</span> },
  { key: 'action', header: 'Action', render: (a) => <code className="text-xs">{a.action}</code> },
  { key: 'entity', header: 'Target', render: (a) => (a.entity ? `${titleCase(a.entity)} #${a.entity_id}` : '—') },
  { key: 'ip_address', header: 'IP', className: 'hidden md:table-cell' },
];

export default function AuditPage() {
  const [page, setPage] = useState(1);
  const query = useAuditLog({ page, pageSize: 50 });
  return (
    <>
      <PageHeader title="Audit Log" subtitle="Every sign-in and change made through the system." />
      <Card padded={false}>
        <QueryState query={query}>
          <DataTable columns={columns} rows={query.data?.data || []} dimmed={query.isPlaceholderData} />
          <Pagination page={page} pageSize={50} total={query.data?.total || 0} onPage={setPage} />
        </QueryState>
      </Card>
    </>
  );
}
