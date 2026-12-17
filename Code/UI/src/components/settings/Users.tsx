'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Area, ConnectionTest, ControlItem, UserItem } from '@/lib/types';
import { loginApi, paths } from '@/lib/api/client';
import { refresh, usePoll } from '@/lib/api/usePoll';
import { setToken } from '@/lib/session';
import { LoginField } from '@/components/login/LoginField';
import { Card, Check, Chip, ReportButton, Segmented } from '@/components/ui/primitives';

const ROLES = ['Operator', 'Admin'] as const;
const SEE: [Area, string][] = [['energy', 'Energy'], ['water', 'Water'], ['lights', 'Lights'], ['history', 'History and reports'], ['schedule', 'Schedule']];
const CONTROL: [ControlItem, string, Area][] = [['pump', 'Water pump', 'water'], ['valve', 'Garden valve', 'water'], ['lights', 'Lights', 'lights']];
const NEW: UserItem = { name: '', admin: false, see: ['energy', 'water', 'lights'], control: [] };
const has = <T,>(list: T[], item: T, on: boolean) => (on ? [...list.filter(i => i !== item), item] : list.filter(i => i !== item));
/** "Sees Energy, Water. Controls Lights." */
const summary = (u: UserItem) => (u.admin ? 'Sees and controls everything' : `Sees ${SEE.filter(([a]) => u.see.includes(a)).map(([, n]) => n).join(', ') || 'alarms only'}. Controls ${CONTROL.filter(([c]) => u.control.includes(c)).map(([, n]) => n).join(', ') || 'nothing'}.`);
const Result = ({ r }: { r?: ConnectionTest }) => <div className="set-result" role="status">{r && <Chip tone={r.ok ? 'good' : 'bad'}>{r.message}</Chip>}</div>;
const Pin = ({ label, value, onChange, max = 6 }: { label: string; value: string; onChange: (v: string) => void; max?: number }) =>
  <LoginField label={label} icon="lock" pin max={max} value={value} onChange={onChange} />;

/** Settings > Users. Admins add and remove people; everyone can change their own PIN. */
export function Users() {
  const me = usePoll(paths.login).data;
  const [users, setUsers] = useState<UserItem[]>();
  const [form, setForm] = useState(NEW); const [pin, setPin] = useState('');
  const set = (change: Partial<UserItem>) => setForm(f => ({ ...f, ...change }));
  const [old, setOld] = useState(''); const [next, setNext] = useState('');
  const [removing, setRemoving] = useState('');
  const [result, setResult] = useState<ConnectionTest>(); const [own, setOwn] = useState<ConnectionTest>(); const [file, setFile] = useState<ConnectionTest & { path?: string }>();
  const load = useCallback(() => loginApi.users().then(setUsers, (e: Error) => { setUsers(undefined); setResult({ ok: false, message: e.message }); }), []);
  const admin = !!me?.admin;
  useEffect(() => { if (admin) { setResult(undefined); void load(); } else setUsers(undefined); }, [admin, load]);

  const run = (job: Promise<unknown>, message: string) => job.then(() => { setResult({ ok: true, message }); setForm(NEW); setPin(''); setRemoving(''); void refresh(paths.login); return load(); }, (e: Error) => setResult({ ok: false, message: e.message }));
  const known = users?.find(u => u.name.toLowerCase() === form.name.trim().toLowerCase());
  return (
    <div className="set-page">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
      <Card title="USERS" right={<Chip tone="info">{users ? `${users.length} of 15` : 'Admin only'}</Chip>}>
        {!admin ? <div className="as" style={{ fontSize: 15 }}>{me?.setupNeeded ? 'No logins yet. Use "Create login" at the top of the window.' : 'Log in as an admin to see and change the users.'}</div> : (
          <>
            <div className="scroll-list" style={{ maxHeight: 280 }}>{users?.map(u => (
              <div key={u.name} className="line" style={{ padding: '10px 0', gap: 12 }}><span style={{ minWidth: 0 }}><span className="an" style={{ fontSize: 16 }}>{u.name}</span><span className="as" style={{ display: 'block' }}>{summary(u)}</span></span>
                <span style={{ display: 'flex', gap: 10, alignItems: 'center', flex: 'none' }}><Chip tone={u.admin ? 'good' : 'info'}>{u.admin ? 'Admin' : 'Operator'}</Chip>
                  <button type="button" className="tdb" onClick={() => { setForm(u); setPin(''); setResult(undefined); }}>Edit</button>
                  <button type="button" className="tdb" onClick={() => (removing === u.name ? void run(loginApi.removeUser(u.name), `${u.name} removed`) : setRemoving(u.name))}>{removing === u.name ? 'Sure? Remove' : 'Remove'}</button></span></div>))}</div>
          </>
        )}
        {!admin && <Result r={result} />}
        <div className="as" style={{ marginTop: 14 }}>This PC shows everything without a login. Alarms are for everyone.</div>
      </Card>
      <Card title="MY PIN" right={me?.user ? <Chip tone="good">{me.user}</Chip> : undefined}>
        {!me?.user ? <div className="as" style={{ fontSize: 15 }}>Log in to change your PIN.</div> : (
          <>
            <div className="set-form"><Pin label="PIN now" value={old} onChange={setOld} max={12} /><Pin label="New PIN (6 numbers)" value={next} onChange={setNext} /></div>
            <div className="set-actions"><ReportButton icon="check" disabled={old.length < 6 || next.length < 6} onClick={() => loginApi.changePin(old, next).then(r => { setToken(r.token); setOld(''); setNext(''); setOwn({ ok: true, message: 'PIN changed' }); }, (e: Error) => setOwn({ ok: false, message: e.message }))}>Change PIN</ReportButton></div>
          </>
        )}
        <Result r={own} />
      </Card>
      </div>
      {admin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
        <Card title={known ? `CHANGE ${known.name.toUpperCase()}` : 'ADD A USER'}>
            <div className="set-form" style={{ margin: '12px 0 18px' }}>
              <LoginField label="Username" icon="user" max={20} value={form.name} onChange={name => set({ name })} />
              <Pin label={known ? 'New PIN (empty = keep)' : 'PIN (6 numbers)'} value={pin} onChange={setPin} />
            </div>
            <div style={{ display: 'flex' }}><Segmented items={ROLES} value={form.admin ? 'Admin' : 'Operator'} onChange={r => set({ admin: r === 'Admin' })} /></div>
            {form.admin ? <div className="as" style={{ margin: '16px 0' }}>Admins see and control everything, and manage users and settings.</div> : (
              <div className="rights">
                <div><div className="kk">CAN SEE ON THE PHONE</div>{SEE.map(([a, n]) => <Check key={a} label={n} checked={form.see.includes(a)} onChange={on => set({ see: has(form.see, a, on), control: on ? form.control : form.control.filter(c => CONTROL.find(x => x[0] === c)![2] !== a) })} />)}</div>
                <div><div className="kk">CAN CONTROL</div>{CONTROL.map(([c, n, area]) => <Check key={c} label={n} checked={form.control.includes(c)} onChange={on => set({ control: has(form.control, c, on), see: on ? has(form.see, area, true) : form.see })} />)}</div>
              </div>
            )}
            <div className="set-actions"><ReportButton icon="check" disabled={!form.name || (pin ? pin.length < 6 : !known)} onClick={() => void run(loginApi.saveUser(form, pin), `${form.name} saved`)}>Save user</ReportButton>{form.name && <button type="button" className="tdb" onClick={() => { setForm(NEW); setPin(''); }}>Clear</button>}</div>
            {result && <Result r={result} />}
        </Card>
        <Card title="PHONE CONNECTION FILE">
          <div className="as" style={{ margin: '0 0 14px' }}>Phones accept only users stamped by this PC. Import this file on each phone, then delete it there: it can control the building.</div>
          <div className="set-actions"><ReportButton icon="file" onClick={() => loginApi.phoneFile().then(r => setFile({ ok: true, message: `Saved: ${r.path}`, path: r.path }), (e: Error) => setFile({ ok: false, message: e.message }))}>Make phone file</ReportButton>{file?.path && <button type="button" className="tdb" onClick={() => window.njDesktop?.showPhoneFile(file.path!)}>Open folder</button>}</div>
          {file && <div className="as" role="status" style={{ marginTop: 12, wordBreak: 'break-all', color: file.ok ? 'var(--good)' : 'var(--bad)' }}>{file.message}</div>}
        </Card>
        </div>
      )}
    </div>
  );
}
