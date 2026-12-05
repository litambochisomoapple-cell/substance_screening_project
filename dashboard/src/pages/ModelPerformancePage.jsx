import { RefreshCw } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useModelEvaluation, useModelTraining } from '../hooks/queries';
import { useSyncModel } from '../hooks/mutations';
import { fmtDateTime, fmtPct } from '../lib/format';
import { Badge, Button, Card, DataTable, EmptyState, ErrorState, PageHeader, QueryState, StatCard } from '../components/ui';

function ConfusionMatrix({ tp, fp, tn, fn }) {
  const cell = (n, label, good) => (
    <div className={`rounded-lg p-4 text-center ${good ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
      <p className="text-2xl font-bold tabular-nums">{n}</p>
      <p className="text-xs">{label}</p>
    </div>
  );
  return (
    <div className="grid grid-cols-[auto_1fr_1fr] gap-2 text-sm">
      <div />
      <p className="text-center text-xs font-medium text-slate-500">Lab: positive</p>
      <p className="text-center text-xs font-medium text-slate-500">Lab: negative</p>
      <p className="self-center text-xs font-medium text-slate-500">Model: suspicious</p>
      {cell(tp, 'True positive', true)}
      {cell(fp, 'False positive', false)}
      <p className="self-center text-xs font-medium text-slate-500">Model: normal</p>
      {cell(fn, 'False negative', false)}
      {cell(tn, 'True negative', true)}
    </div>
  );
}

function FieldEvaluation({ query }) {
  return (
    <QueryState query={query}>
      {(() => {
        const ev = query.data?.evaluation?.[0];
        if (!ev || !ev.samples) {
          return (
            <Card title="Field evaluation">
              <EmptyState title="No lab-confirmed inspections yet"
                hint="Record lab results on completed inspections, or run: python simulate_device.py --evaluate 100" />
            </Card>
          );
        }
        return (
          <>
            <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <StatCard label="Accuracy" value={fmtPct(ev.accuracy)} tone="blue" hint={`${ev.samples} lab-confirmed inspections`} />
              <StatCard label="Precision" value={fmtPct(ev.precision)} tone="green" hint="flagged items that were real" />
              <StatCard label="Recall" value={fmtPct(ev.recall)} tone="green" hint="real items that were flagged" />
              <StatCard label="False-positive rate" value={fmtPct(ev.false_positive_rate)} tone="red" hint="clean items wrongly flagged" />
              <StatCard label="Avg response" value={ev.avg_response_ms != null ? `${ev.avg_response_ms} ms` : '—'} tone="amber" hint="backend → model → backend" />
            </div>
            <Card title={`Confusion matrix — ${ev.name} v${ev.version} (model vs. lab result)`} className="mb-6">
              <div className="max-w-xl"><ConfusionMatrix {...ev} /></div>
              <p className="mt-4 text-xs text-slate-500">F1 score: {fmtPct(ev.f1)}. Inconclusive lab results are excluded.</p>
            </Card>
          </>
        );
      })()}
    </QueryState>
  );
}

function TrainingComparison({ query }) {
  if (query.isPending) return null;
  if (query.isError) return <Card title="Training comparison"><ErrorState error={query.error} onRetry={query.refetch} /></Card>;
  const { results = [], best, training_samples: n, data } = query.data;
  const chart = results.map((r) => ({ name: r.name, Accuracy: r.accuracy, Precision: r.precision, Recall: r.recall, F1: r.f1 }));
  const columns = [
    { key: 'name', header: 'Algorithm', render: (r) => <span className="font-medium">{r.name} {r.name === best && <Badge tone="green">selected</Badge>}</span> },
    { key: 'accuracy', header: 'Accuracy', render: (r) => fmtPct(r.accuracy) },
    { key: 'precision', header: 'Precision', render: (r) => fmtPct(r.precision) },
    { key: 'recall', header: 'Recall', render: (r) => fmtPct(r.recall) },
    { key: 'f1', header: 'F1', render: (r) => fmtPct(r.f1) },
    { key: 'fpr', header: 'FPR', render: (r) => fmtPct(r.fpr) },
    { key: 'cm', header: 'TP / FP / TN / FN', render: (r) => <span className="tabular-nums text-slate-500">{r.tp} / {r.fp} / {r.tn} / {r.fn}</span> },
  ];
  return (
    <Card title={`Training comparison — test set (${n} training samples)`}>
      <div className="mb-4 h-72">
        <ResponsiveContainer>
          <BarChart data={chart} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="name" tick={{ fontSize: 12 }} />
            <YAxis domain={[0.5, 1]} tickFormatter={(v) => `${Math.round(v * 100)}%`} tick={{ fontSize: 11 }} />
            <Tooltip formatter={(v) => fmtPct(v)} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Accuracy" fill="#2563eb" />
            <Bar dataKey="Precision" fill="#16a34a" />
            <Bar dataKey="Recall" fill="#d97706" />
            <Bar dataKey="F1" fill="#7c3aed" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable columns={columns} rows={results} rowKey="name" />
      <p className="mt-3 text-xs text-slate-500">Data: {data}</p>
    </Card>
  );
}

export default function ModelPerformancePage() {
  const { hasRole } = useAuth();
  const evaluation = useModelEvaluation();
  const training = useModelTraining();
  const sync = useSyncModel();
  const active = evaluation.data?.models?.find((m) => m.is_active);

  return (
    <>
      <PageHeader
        title="Model Performance"
        subtitle={active ? `Active model: ${active.name} v${active.version} (${active.algorithm}), trained ${fmtDateTime(active.trained_at)}` : 'Objective 4: accuracy, response time and false positives'}
        actions={hasRole('admin') && (
          <Button variant="secondary" icon={RefreshCw} loading={sync.isPending} onClick={() => sync.mutate()}>Sync metrics from ML service</Button>
        )}
      />
      <FieldEvaluation query={evaluation} />
      <TrainingComparison query={training} />
    </>
  );
}
