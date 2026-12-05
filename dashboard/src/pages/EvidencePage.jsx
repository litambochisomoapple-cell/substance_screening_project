import { useState } from 'react';
import { Link } from 'react-router';
import { useInspection, useInspections } from '../hooks/queries';
import { fmtDateTime } from '../lib/format';
import EvidencePanel from '../components/domain/EvidencePanel';
import { Badge, Card, EmptyState, Input, PageHeader, QueryState, Spinner } from '../components/ui';

export default function EvidencePage() {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const list = useInspections({ q: search, status: 'completed', page: 1, pageSize: 30 });
  const detail = useInspection(selected);

  return (
    <>
      <PageHeader title="Evidence" subtitle="Tamper-evident chain of custody. Each record stores the SHA-256 hash of the one before it, so any edit or deletion breaks the chain." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Completed inspections" padded={false}>
          <div className="border-b border-slate-100 p-3">
            <Input placeholder="Search reference…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <QueryState query={list} empty={list.data?.total === 0 && 'No completed inspections'}>
            <ul className="max-h-[560px] divide-y divide-slate-100 overflow-y-auto">
              {(list.data?.data || []).map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setSelected(r.id)}
                    className={`flex w-full items-center gap-2 px-4 py-3 text-left text-sm hover:bg-slate-50 ${selected === r.id ? 'bg-blue-50' : ''}`}>
                    <span className="flex-1">
                      <span className="block font-medium text-slate-800">{r.inspection_ref}</span>
                      <span className="text-xs text-slate-500">{fmtDateTime(r.started_at)}</span>
                    </span>
                    <Badge value={r.label || 'pending'} />
                  </button>
                </li>
              ))}
            </ul>
          </QueryState>
        </Card>

        <div className="lg:col-span-2">
          {!selected && <Card><EmptyState title="Choose an inspection" hint="Its custody timeline and integrity check will appear here." /></Card>}
          {selected && detail.isPending && <Card><Spinner /></Card>}
          {selected && detail.data && (
            <>
              <p className="mb-3 text-sm text-slate-500">
                Showing <Link className="font-medium text-accent hover:underline" to={`/inspections/${selected}`}>{detail.data.inspection.inspection_ref}</Link>
              </p>
              <EvidencePanel key={selected} inspectionId={selected} entries={detail.data.evidence} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
