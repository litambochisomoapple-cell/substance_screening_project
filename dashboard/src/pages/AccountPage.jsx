import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useChangePassword } from '../hooks/mutations';
import { Badge, Button, Card, Field, Input, PageHeader } from '../components/ui';

export default function AccountPage() {
  const { user } = useAuth();
  const change = useChangePassword();
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const mismatch = form.confirm && form.confirm !== form.new_password;

  const submit = (e) => {
    e.preventDefault();
    if (mismatch) return;
    change.mutate(
      { current_password: form.current_password, new_password: form.new_password },
      { onSuccess: () => setForm({ current_password: '', new_password: '', confirm: '' }) },
    );
  };

  return (
    <>
      <PageHeader title="My account" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Profile">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-slate-500">Name</dt><dd>{user.full_name}</dd>
            <dt className="text-slate-500">Email</dt><dd>{user.email}</dd>
            <dt className="text-slate-500">Role</dt><dd><Badge value={user.role} /></dd>
          </dl>
        </Card>
        <Card title="Change password">
          <form className="space-y-3" onSubmit={submit}>
            <Field label="Current password"><Input type="password" autoComplete="current-password" required value={form.current_password} onChange={set('current_password')} /></Field>
            <Field label="New password" hint="At least 8 characters"><Input type="password" autoComplete="new-password" required minLength={8} value={form.new_password} onChange={set('new_password')} /></Field>
            <Field label="Confirm new password"><Input type="password" autoComplete="new-password" required value={form.confirm} onChange={set('confirm')} /></Field>
            {mismatch && <p className="text-sm text-danger">The passwords do not match.</p>}
            <Button type="submit" loading={change.isPending} disabled={mismatch}>Change password</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
