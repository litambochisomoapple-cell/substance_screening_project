import { Link, useParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { useInspection } from '../hooks/queries';
import { fmtDateTime, fmtNum, titleCase } from '../lib/format';
import ReadingsChart from '../components/domain/ReadingsChart';
import VerdictCard from '../components/domain/VerdictCard';
import EvidencePanel from '../components/domain/EvidencePanel';
import LabResultPanel from '../components/domain/LabResultPanel';
import ZambiaMap from '../components/domain/ZambiaMap';
import { Badge, Card, ErrorState, PageHeader, Spinner } from '../components/ui';

function Facts({ items }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-slate-500">{k}</dt>
          <dd className="text-slate-800">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function InspectionDetailPage() {
  const { id } = useParams();
  const query = useInspection(id);

  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  const { inspection: i, readings, classification: c, alerts, evidence, lab_result: lab } = query.data;

  return (
    <>
      <Link to="/inspections" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-accent">
        <ArrowLeft className="size-4" /> All inspections
      </Link>
      <PageHeader
        title={i.inspection_ref}
        subtitle={`${titleCase(i.item_category)}${i.item_description ? ` — ${i.item_description}` : ''}`}
        actions={<Badge value={i.status} />}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <VerdictCard
            verdict={c && { ...c, severity: alerts[0]?.severity }}
            cancelled={i.status === 'cancelled'}
            pendingText="Not classified yet — complete it on the Live Screening page."
          />
          <Card title="Details">
            <Facts items={[
              ['Station', i.station_name],
              ['Device', i.device_uid],
              ['Officer', i.officer_name],
              ['Started', fmtDateTime(i.started_at)],
              ['Ended', fmtDateTime(i.ended_at)],
              ['GPS', i.latitude != null ? `${fmtNum(i.latitude, 4)}, ${fmtNum(i.longitude, 4)}` : null],
              ['Model', c ? `${c.algorithm} v${c.model_version}` : null],
              ['Readings', readings.length],
            ]} />
          </Card>
          {alerts.length > 0 && (
            <Card title="Alerts">
              <ul className="space-y-2 text-sm">
                {alerts.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-500">#{a.id}</span>
                    <Badge value={a.severity} /><Badge value={a.status} />
                    {a.acknowledged_by_name && <span className="text-xs text-slate-500">by {a.acknowledged_by_name}</span>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card title="Sensor readings"><ReadingsChart readings={readings} /></Card>
          <div className="grid gap-6 xl:grid-cols-2">
            <LabResultPanel inspection={i} labResult={lab} verdictLabel={c?.label} />
            {i.latitude != null && (
              <Card title="Location" padded={false}>
                <div className="p-2">
                  <ZambiaMap height={260} zoom={9} center={[i.latitude, i.longitude]}
                    points={[{ ...i, label: c?.label, confidence: c?.confidence }]} />
                </div>
              </Card>
            )}
          </div>
          <EvidencePanel inspectionId={i.id} entries={evidence} />
        </div>
      </div>
    </>
  );
}
