import { useState } from 'react';
import { Link2, ShieldCheck, ShieldX } from 'lucide-react';
import { EVIDENCE_ACTIONS, STAFF } from '../../config/constants';
import { useAuth } from '../../context/AuthContext';
import { useEvidenceVerification } from '../../hooks/queries';
import { useAddEvidence } from '../../hooks/mutations';
import { fmtDateTime, titleCase } from '../../lib/format';
import { Badge, Button, Card, EmptyState, Field, Select, Textarea } from '../ui';

function VerifyResult({ result }) {
  if (!result) return null;
  return result.valid ? (
    <div className="flex items-start gap-3 rounded-lg bg-green-50 p-3 text-sm text-green-800">
      <ShieldCheck className="size-5 shrink-0" />
      <p>Chain intact: all {result.entries} records match their SHA-256 hashes. Nothing was edited or deleted.</p>
    </div>
  ) : (
    <div className="flex items-start gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
      <ShieldX className="size-5 shrink-0" />
      <p><strong>Tampering detected</strong> at record #{result.broken_at_record}: {result.reason}.</p>
    </div>
  );
}

function AddEntryForm({ inspectionId }) {
  const [action, setAction] = useState('sample_collected');
  const [notes, setNotes] = useState('');
  const add = useAddEvidence(inspectionId);
  const submit = (e) => {
    e.preventDefault();
    add.mutate({ action, notes }, { onSuccess: () => setNotes('') });
  };
  return (
    <form onSubmit={submit} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-[200px_1fr_auto] sm:items-end">
      <Field label="Action"><Select value={action} onChange={(e) => setAction(e.target.value)} options={EVIDENCE_ACTIONS} /></Field>
      <Field label="Notes"><Textarea rows={1} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Sealed bag #A-104" /></Field>
      <Button type="submit" loading={add.isPending}>Add entry</Button>
    </form>
  );
}

// Chain-of-custody timeline with a "Verify integrity" button.
export default function EvidencePanel({ inspectionId, entries }) {
  const { hasRole } = useAuth();
  const [checked, setChecked] = useState(false);
  const verify = useEvidenceVerification(inspectionId, checked);

  return (
    <Card
      title="Chain of custody"
      actions={(
        <Button
          size="sm"
          variant="secondary"
          icon={ShieldCheck}
          loading={verify.isFetching}
          disabled={!entries?.length}
          onClick={() => (checked ? verify.refetch() : setChecked(true))}
        >
          Verify integrity
        </Button>
      )}
    >
      {checked && verify.data && <div className="mb-4"><VerifyResult result={verify.data} /></div>}
      {verify.isError && <p className="mb-4 text-sm text-danger">{verify.error.message}</p>}

      {entries?.length ? (
        <ol className="relative space-y-5 border-l-2 border-slate-200 pl-6">
          {entries.map((e) => (
            <li key={e.id} className="relative">
              <span className="absolute -left-[31px] top-1 flex size-4 items-center justify-center rounded-full bg-accent ring-4 ring-white" />
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="blue">{titleCase(e.action)}</Badge>
                <span className="text-xs text-slate-500">{fmtDateTime(e.created_at)} · {e.performed_by_name}</span>
              </div>
              {e.notes && <p className="mt-1 text-sm text-slate-700">{e.notes}</p>}
              <p className="mt-1 flex items-center gap-1 font-mono text-[11px] text-slate-400" title={e.record_hash}>
                <Link2 className="size-3" /> {e.record_hash.slice(0, 20)}…
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState title="No custody records yet" hint="The first entry is written when the inspection is completed." />
      )}

      {hasRole(...STAFF) && entries?.length > 0 && <AddEntryForm inspectionId={inspectionId} />}
    </Card>
  );
}
