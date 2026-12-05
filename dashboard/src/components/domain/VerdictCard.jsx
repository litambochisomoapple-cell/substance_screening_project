import { CheckCircle2, Clock, ShieldAlert, XCircle } from 'lucide-react';
import { fmtPct } from '../../lib/format';
import { Badge } from '../ui';

// The big NORMAL / SUSPICIOUS result. `verdict` = { label, confidence, severity?, response_time_ms? }
export default function VerdictCard({ verdict, cancelled, pendingText = 'Waiting for the screening to finish' }) {
  if (!verdict && cancelled) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl bg-slate-100 p-8 text-center text-slate-600">
        <XCircle className="size-10" />
        <p className="text-lg font-semibold">CANCELLED</p>
        <p className="text-sm">This inspection was stopped before it was classified.</p>
      </div>
    );
  }
  if (!verdict) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50 p-8 text-center text-amber-800">
        <Clock className="size-10" />
        <p className="text-lg font-semibold">PENDING</p>
        <p className="text-sm">{pendingText}</p>
      </div>
    );
  }
  const suspicious = verdict.label === 'suspicious';
  const Icon = suspicious ? ShieldAlert : CheckCircle2;
  return (
    <div className={`flex flex-col items-center gap-2 rounded-xl p-8 text-center text-white ${suspicious ? 'pulse-danger bg-danger' : 'bg-ok'}`}>
      <Icon className="size-12" />
      <p className="text-3xl font-black tracking-wide">{suspicious ? 'SUSPICIOUS' : 'NORMAL'}</p>
      <p className="text-sm opacity-90">Confidence {fmtPct(verdict.confidence)}</p>
      <div className="mt-1 flex flex-wrap justify-center gap-2">
        {verdict.severity && <Badge value={verdict.severity} className="bg-white/90">{`${verdict.severity} severity`}</Badge>}
        {verdict.response_time_ms != null && (
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs">model answered in {verdict.response_time_ms} ms</span>
        )}
      </div>
      {suspicious && <p className="mt-2 text-xs opacity-90">Screening result only — send a sample for lab confirmation.</p>}
    </div>
  );
}
