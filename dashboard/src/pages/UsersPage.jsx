import { useState } from 'react';
import { Pencil, UserPlus } from 'lucide-react';
import { ROLES } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { useStations, useUsers } from '../hooks/queries';
import { useSaveUser } from '../hooks/mutations';
import { fmtDateTime, timeAgo } from '../lib/format';
import { Badge, Button, Card, DataTable, Field, Input, Modal, PageHeader, QueryState, Select } from '../components/ui';

function UserForm({ user, stations, onSubmit, busy, isSelf }) {
  const [form, setForm] = useState({
    service_number: '', email: '', password: '',
    full_name: user?.full_name || '',
    phone: user?.phone || '',
    role: user?.role || 'officer',
    station_id: user?.station_id ? String(user.station_id) : '',
    is_active: user ? Boolean(user.is_active) : true,
  });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  return (
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSubmit(form); }}>
      {!user && <Field label="Service number"><Input required value={form.service_number} onChange={set('service_number')} placeholder="OFF-0123" /></Field>}
      {!user && <Field label="Email"><Input required type="email" value={form.email} onChange={set('email')} /></Field>}
      <Field label="Full name"><Input required value={form.full_name} onChange={set('full_name')} /></Field>
      <Field label="Phone"><Input value={form.phone} onChange={set('phone')} placeholder="+260…" /></Field>
      <Field label="Role"><Select value={form.role} onChange={set('role')} options={ROLES} disabled={isSelf} /></Field>
      <Field label="Station"><Select value={form.station_id} onChange={set('station_id')} placeholder="— none —" options={stations.map((s) => ({ value: String(s.id), label: s.name }))} /></Field>
      <Field label={user ? 'New password (leave blank to keep)' : 'Password'} hint="At least 8 characters">
        <Input type="password" autoComplete="new-password" required={!user} minLength={8} value={form.password} onChange={set('password')} />
      </Field>
      {user && (
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" checked={form.is_active} disabled={isSelf} onChange={set('is_active')} /> Account active
        </label>
      )}
      <div className="sm:col-span-2"><Button type="submit" className="w-full" loading={busy}>{user ? 'Save changes' : 'Create user'}</Button></div>
    </form>
  );
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const users = useUsers();
  const stations = useStations();
  const save = useSaveUser();
  const [editing, setEditing] = useState(null); // null | 'new' | user

  const submit = (form) => {
    const body = { ...form, station_id: form.station_id || null };
    if (!body.password) delete body.password;
    if (editing !== 'new') {
      delete body.service_number;
      delete body.email;
      body.id = editing.id;
    }
    save.mutate(body, { onSuccess: () => setEditing(null) });
  };

  const columns = [
    { key: 'full_name', header: 'Name', render: (u) => <div><p className="font-medium">{u.full_name}</p><p className="text-xs text-slate-500">{u.email}</p></div> },
    { key: 'service_number', header: 'Service no.' },
    { key: 'role', header: 'Role', render: (u) => <Badge value={u.role} /> },
    { key: 'station_name', header: 'Station', className: 'hidden md:table-cell' },
    { key: 'is_active', header: 'Status', render: (u) => <Badge tone={u.is_active ? 'green' : 'slate'}>{u.is_active ? 'Active' : 'Disabled'}</Badge> },
    { key: 'last_login', header: 'Last login', className: 'hidden lg:table-cell', render: (u) => <span title={fmtDateTime(u.last_login)}>{timeAgo(u.last_login)}</span> },
    { key: 'edit', header: '', render: (u) => <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(u)}>Edit</Button> },
  ];

  return (
    <>
      <PageHeader title="Users" subtitle="Officers, supervisors, analysts and administrators."
        actions={<Button icon={UserPlus} onClick={() => setEditing('new')}>Add user</Button>} />
      <Card padded={false}>
        <QueryState query={users}><DataTable columns={columns} rows={users.data || []} /></QueryState>
      </Card>
      <Modal wide open={Boolean(editing)} title={editing === 'new' ? 'Add user' : `Edit ${editing?.full_name}`} onClose={() => setEditing(null)}>
        {editing && (
          <UserForm key={editing === 'new' ? 'new' : editing.id} user={editing === 'new' ? null : editing}
            stations={stations.data || []} onSubmit={submit} busy={save.isPending} isSelf={editing !== 'new' && editing.id === me.id} />
        )}
      </Modal>
    </>
  );
}
