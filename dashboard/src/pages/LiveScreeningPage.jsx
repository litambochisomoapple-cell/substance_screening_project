import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { BatteryMedium, CirclePlay, CircleStop, Radio, XCircle } from 'lucide-react';
import { CATEGORIES, SENSORS } from '../config/constants';
import { useDevices, useLiveReadings } from '../hooks/queries';
import { useCancelInspection, useCompleteInspection, useStartInspection } from '../hooks/mutations';
import { fmtNum, timeAgo } from '../lib/format';
import ReadingsChart from '../components/domain/ReadingsChart';
import VerdictCard from '../components/domain/VerdictCard';
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, QueryState, Select } from '../components/ui';

function Gauge({ sensor, value }) {
  const pct = value == null ? 0 : Math.min(100, (value / sensor.max) * 100);
  const color = pct > 75 ? 'bg-danger' : pct > 50 ? 'bg-warn' : 'bg-ok';
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold text-slate-700">{sensor.label}</p>
        <p className="text-xs text-slate-400">{sensor.hint}</p>
      </div>
      <p className="my-2 text-2xl font-bold tabular-nums text-slate-900">
        {fmtNum(value)} <span className="text-sm font-normal text-slate-500">{sensor.unit}</span>
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function LiveScreeningPage() {
  const devices = useDevices();
  const [deviceUid, setDeviceUid] = useState('');
  const [category, setCategory] = useState('cosmetic');
  const [description, setDescription] = useState('');
  const [verdict, setVerdict] = useState(null);

  const start = useStartInspection();
  const complete = useCompleteInspection();
  const cancel = useCancelInspection();

  // Online devices first, then devices with a running inspection, then the rest.
  const available = useMemo(() => {
    const rank = (d) => (d.status === 'online' ? 0 : d.active_inspection_id ? 1 : 2);
    return (devices.data || []).filter((d) => d.status !== 'maintenance').sort((a, b) => rank(a) - rank(b));
  }, [devices.data]);
  const device = available.find((d) => d.device_uid === deviceUid);
  const activeId = device?.active_inspection_id ?? null;

  // Pick the first online device automatically.
  useEffect(() => {
    if (!deviceUid && available.length) {
      setDeviceUid((available.find((d) => d.status === 'online') || available[0]).device_uid);
    }
  }, [available, deviceUid]);

  const live = useLiveReadings(deviceUid, activeId);
  const readings = live.data || [];
  // While an inspection runs (or right after it finished) chart only its readings;
  // otherwise show the device's idle stream.
  const shownId = activeId ?? verdict?.inspection_id ?? null;
  const inspectionReadings = shownId ? readings.filter((r) => r.inspection_id === shownId) : readings;
  const latest = inspectionReadings[inspectionReadings.length - 1];

  const onStart = () => {
    setVerdict(null);
    start.mutate({ device_uid: deviceUid, item_category: category, item_description: description });
  };
  const onComplete = () => complete.mutate(activeId, { onSuccess: (v) => setVerdict(v) });

  return (
    <>
      <PageHeader title="Live Screening" subtitle="Start an inspection, hold the device near the item, then complete it to get the model's verdict." />

      <QueryState query={devices} empty={devices.data?.length === 0 && 'No devices registered'} emptyHint="Register a device on the Devices page, or run the simulator with --live.">
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="Inspection" className="lg:col-span-1">
            <div className="space-y-4">
              <Field label="Device">
                <Select value={deviceUid} onChange={(e) => { setDeviceUid(e.target.value); setVerdict(null); }}
                  options={available.map((d) => ({ value: d.device_uid, label: `${d.device_uid} — ${d.status}${d.name ? ` (${d.name})` : ''}` }))} />
              </Field>
              {device && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <Badge value={device.status} />
                  <span className="inline-flex items-center gap-1"><BatteryMedium className="size-4" />{device.battery_level ?? '—'}%</span>
                  <span>last seen {timeAgo(device.last_seen)}</span>
                </div>
              )}

              {activeId ? (
                <div className="space-y-3 rounded-lg bg-amber-50 p-4">
                  <p className="flex items-center gap-2 text-sm font-medium text-amber-800">
                    <Radio className="size-4 animate-pulse" /> Inspection #{activeId} in progress
                  </p>
                  <p className="text-xs text-amber-700">{inspectionReadings.length} reading(s) received</p>
                  <div className="flex flex-wrap gap-2">
                    <Button icon={CircleStop} variant="success" loading={complete.isPending} disabled={!inspectionReadings.length} onClick={onComplete}>
                      Complete &amp; classify
                    </Button>
                    <Button icon={XCircle} variant="secondary" loading={cancel.isPending} onClick={() => cancel.mutate({ id: activeId })}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <>
                  <Field label="Item category"><Select value={category} onChange={(e) => setCategory(e.target.value)} options={CATEGORIES} /></Field>
                  <Field label="Description (optional)">
                    <Input value={description} maxLength={255} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. 3 jars of body lotion, blue lid" />
                  </Field>
                  <Button icon={CirclePlay} className="w-full" disabled={!deviceUid} loading={start.isPending} onClick={onStart}>Start inspection</Button>
                  {device?.status === 'offline' && (
                    <p className="text-xs text-amber-700">This device is offline. Readings will appear once it sends data (simulator: <code>--live</code>).</p>
                  )}
                </>
              )}
            </div>
          </Card>

          <div className="space-y-6 lg:col-span-2">
            <VerdictCard
              verdict={verdict && verdict.inspection_id !== activeId ? verdict : null}
              pendingText={activeId ? 'Collecting readings… press "Complete & classify" when ready.' : 'Start an inspection to screen an item.'}
            />
            {verdict && verdict.inspection_id !== activeId && (
              <p className="text-center text-sm">
                <Link className="text-accent hover:underline" to={`/inspections/${verdict.inspection_id}`}>Open the full inspection record →</Link>
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {SENSORS.map((s) => <Gauge key={s.key} sensor={s} value={latest?.[s.key]} />)}
        </div>

        <Card title={`Live gas readings${deviceUid ? ` — ${deviceUid}` : ''}`} className="mt-6">
          {deviceUid ? <ReadingsChart readings={inspectionReadings} animate={false} /> : <EmptyState title="Choose a device" />}
        </Card>
      </QueryState>
    </>
  );
}
