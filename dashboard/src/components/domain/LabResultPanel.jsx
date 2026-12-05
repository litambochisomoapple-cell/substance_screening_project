import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { LAB_OUTCOMES, MANAGERS } from '../../config/constants';
import { useAuth } from '../../context/AuthContext';
import { useAddLabResult } from '../../hooks/mutations';
import { fmtDateTime } from '../../lib/format';
import { Badge, Button, Card, Field, Input, Select } from '../ui';

// Lab confirmation = ground truth used to measure accuracy and false positives (Objective 4).
export default function LabResultPanel({ inspection, labResult, verdictLabel }) {
  const { hasRole } = useAuth();
  const [form, setForm] = useState({ outcome: '', lab_reference: '', substance_class: '' });
  const add = useAddLabResult(inspection.id);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (labResult) {
    const agrees = (labResult.outcome === 'positive') === (verdictLabel === 'suspicious');
    return (
      <Card title="Lab confirmation">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <dt className="text-slate-500">Outcome</dt><dd><Badge value={labResult.outcome} /></dd>
          <dt className="text-slate-500">Lab reference</dt><dd>{labResult.lab_reference || '—'}</dd>
          <dt className="text-slate-500">Substance class</dt><dd>{labResult.substance_class || '—'}</dd>
          <dt className="text-slate-500">Recorded</dt><dd>{fmtDateTime(labResult.created_at)} · {labResult.entered_by_name || '—'}</dd>
        </dl>
        {labResult.outcome !== 'inconclusive' && verdictLabel && (
          <p className={`mt-4 rounded-lg p-3 text-sm ${agrees ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-800'}`}>
            {agrees ? 'The field screening agreed with the lab.' : `The field screening said "${verdictLabel}" but the lab disagreed — this counts as a ${verdictLabel === 'suspicious' ? 'false positive' : 'false negative'}.`}
          </p>
        )}
      </Card>
    );
  }

  if (inspection.status !== 'completed') {
    return <Card title="Lab confirmation"><p className="text-sm text-slate-500">Available after the inspection is completed.</p></Card>;
  }
  if (!hasRole(...MANAGERS)) {
    return <Card title="Lab confirmation"><p className="text-sm text-slate-500">Awaiting lab result (entered by a supervisor).</p></Card>;
  }

  return (
    <Card title="Record lab result">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); add.mutate(form); }}>
        <Field label="Outcome">
          <Select required value={form.outcome} onChange={set('outcome')} options={LAB_OUTCOMES} placeholder="Choose…" />
        </Field>
        <Field label="Lab reference"><Input value={form.lab_reference} onChange={set('lab_reference')} placeholder="e.g. LAB-2026-0153" /></Field>
        <Field label="Substance class (if positive)"><Input value={form.substance_class} onChange={set('substance_class')} placeholder="e.g. Cannabinoid" /></Field>
        <Button type="submit" icon={FlaskConical} loading={add.isPending} disabled={!form.outcome}>Save lab result</Button>
      </form>
    </Card>
  );
}
