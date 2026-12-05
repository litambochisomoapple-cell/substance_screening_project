import { useState } from 'react';
import { BatteryMedium, Copy, KeyRound, Pencil, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useDevices, useStations, useUsers } from '../hooks/queries';
import { useRegisterDevice, useRotateDeviceKey, useUpdateDevice } from '../hooks/mutations';
import { fmtDateTime, timeAgo } from '../lib/format';
import { Badge, Button, Card, DataTable, Field, Input, Modal, PageHeader, QueryState, Select } from '../components/ui';

// Shown once after registering a device or rotating its key.
function KeyModal({ secret, onClose }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(secret.api_key); toast.success('Key copied'); } catch { toast.error('Copy failed — select the text instead'); }
  };
  return (
    <Modal open={Boolean(secret)} title={`Device key for ${secret?.device_uid}`} onClose={onClose}
      footer={<Button onClick={onClose}>I have saved it</Button>}>
      <p className="mb-3 text-sm text-slate-600">Copy this key into the device firmware (header <code>X-Device-Key</code>). <strong>It will not be shown again.</strong></p>
      <div className="flex items-center gap-2 rounded-lg bg-slate-100 p-3">
        <code className="flex-1 break-all text-xs">{secret?.api_key}</code>
        <Button size="sm" variant="secondary" icon={Copy} onClick={copy}>Copy</Button>
      </div>
    </Modal>
  );
}

function DeviceForm({ device, stations, officers, onSubmit, busy }) {
  const [form, setForm] = useState({
    device_uid: device?.device_uid || '',
    name: device?.name || '',
    station_id: device?.station_id ? String(device.station_id) : '',
    assigned_officer_id: device?.assigned_officer_id ? String(device.assigned_officer_id) : '',
    maintenance: device?.status === 'maintenance',
  });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  return (
    <form id="device-form" className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit(form); }}>
      {!device && <Field label="Device ID" hint="e.g. DEV-002 or the ESP32 MAC address"><Input required value={form.device_uid} onChange={set('device_uid')} /></Field>}
      <Field label="Name"><Input value={form.name} onChange={set('name')} placeholder="Handheld unit 2" /></Field>
      <Field label="Station"><Select value={form.station_id} onChange={set('station_id')} placeholder="— none —" options={stations.map((s) => ({ value: String(s.id), label: s.name }))} /></Field>
      <Field label="Assigned officer"><Select value={form.assigned_officer_id} onChange={set('assigned_officer_id')} placeholder="— none —" options={officers.map((u) => ({ value: String(u.id), label: `${u.full_name} (${u.role})` }))} /></Field>
      {device && (
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.maintenance} onChange={set('maintenance')} /> Under maintenance (cannot start inspections)</label>
      )}
      <Button type="submit" className="w-full" loading={busy}>{device ? 'Save changes' : 'Register device'}</Button>
    </form>
  );
}

export default function DevicesPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const devices = useDevices();
  const stations = useStations();
  const users = useUsers();
  const register = useRegisterDevice();
  const update = useUpdateDevice();
  const rotate = useRotateDeviceKey();
  const [editing, setEditing] = useState(null); // null | 'new' | device
  const [secret, setSecret] = useState(null);

  const officers = (users.data || []).filter((u) => u.is_active);

  const save = (form) => {
    const body = {
      name: form.name,
      station_id: form.station_id || null,
      assigned_officer_id: form.assigned_officer_id || null,
    };
    if (editing === 'new') {
      register.mutate({ ...body, device_uid: form.device_uid }, { onSuccess: (d) => { setEditing(null); setSecret(d); } });
    } else {
      update.mutate({ id: editing.id, ...body, maintenance: form.maintenance }, { onSuccess: () => setEditing(null) });
    }
  };

  const columns = [
    { key: 'device_uid', header: 'Device', render: (d) => <div><p className="font-medium">{d.device_uid}</p><p className="text-xs text-slate-500">{d.name || '—'}</p></div> },
    { key: 'status', header: 'Status', render: (d) => <Badge value={d.status} /> },
    { key: 'battery_level', header: 'Battery', render: (d) => <span className="inline-flex items-center gap-1"><BatteryMedium className="size-4 text-slate-400" />{d.battery_level ?? '—'}%</span> },
    { key: 'last_seen', header: 'Last seen', render: (d) => <span title={fmtDateTime(d.last_seen)}>{timeAgo(d.last_seen)}</span> },
    { key: 'station_name', header: 'Station', className: 'hidden md:table-cell' },
    { key: 'officer_name', header: 'Officer', className: 'hidden lg:table-cell' },
    { key: 'active', header: 'Inspection', render: (d) => (d.active_inspection_id ? <Badge value="in_progress">#{d.active_inspection_id}</Badge> : '—') },
    {
      key: 'actions', header: '',
      render: (d) => (
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(d)}>Edit</Button>
          {isAdmin && (
            <Button size="sm" variant="ghost" icon={KeyRound} loading={rotate.isPending && rotate.variables === d.id}
              onClick={() => rotate.mutate(d.id, { onSuccess: setSecret })}>New key</Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Devices" subtitle="Screening units. A device is online if it sent data in the last 2 minutes."
        actions={isAdmin && <Button icon={Plus} onClick={() => setEditing('new')}>Register device</Button>} />
      <Card padded={false}>
        <QueryState query={devices} empty={devices.data?.length === 0 && 'No devices registered'}>
          <DataTable columns={columns} rows={devices.data || []} />
        </QueryState>
      </Card>

      <Modal open={Boolean(editing)} title={editing === 'new' ? 'Register device' : `Edit ${editing?.device_uid}`} onClose={() => setEditing(null)}>
        {editing && (
          <DeviceForm key={editing === 'new' ? 'new' : editing.id} device={editing === 'new' ? null : editing}
            stations={stations.data || []} officers={officers} onSubmit={save} busy={register.isPending || update.isPending} />
        )}
      </Modal>
      <KeyModal secret={secret} onClose={() => setSecret(null)} />
    </>
  );
}
