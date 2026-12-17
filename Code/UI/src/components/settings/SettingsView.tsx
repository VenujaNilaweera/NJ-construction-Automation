'use client';
import { useEffect, useState } from 'react';
import type { AppSettings, AwsSignIn, ConnectionTest, DataSource, SettingsForm } from '@/lib/types';
import { ApiError, paths, settingsApi } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';
import { Chip, ReportButton, Segmented } from '@/components/ui/primitives';
import { Icon, type IconName } from '@/components/ui/Icon';
import { AwsGuide } from './AwsGuide';
import { ActivityLog } from './ActivityLog';
import { Users } from './Users';
import { WaterLevels } from './WaterLevels';
import { Appearance } from './Appearance';
import { Security } from './Security';
import { Developer } from './Developer';
import { Group, Row, Value } from './parts';

const SOURCES: Record<DataSource, string> = { aws: 'AWS cloud', plc: 'Direct PLC', simulation: 'Simulation' };
/** What can be chosen. Simulation is only for development, so it is not offered. */
const CHOICES: Record<'aws' | 'plc', string> = { aws: SOURCES.aws, plc: SOURCES.plc };
/** Already set up: the form stays closed. */
const isSetUp = (s: AppSettings) => s.source === 'plc' || (s.source === 'aws' && (s.signIn === 'certificate' ? !!s.certificateFolder && !!s.endpoint : !!s.savedKeyId));
const SIGN_INS: Record<AwsSignIn, string> = { certificate: 'Certificate', access_key: 'Access key' };
const toForm = ({ savedKeyId: _, ...shared }: AppSettings): SettingsForm => ({ ...shared, accessKeyId: '', secretAccessKey: '' });
/** 45 -> "45 s ago", 22207 -> "6 h 10 min ago". */
const ago = (s: number) => (s < 120 ? `${s} s ago` : s < 7200 ? `${Math.round(s / 60)} min ago` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min ago`);
const failure = (e: unknown): ConnectionTest => ({ ok: false, message: e instanceof ApiError ? e.message : String(e) });

/** Segmented control over a { value: label } map. */
function Choice<T extends string>({ options, value, onChange }: { options: Record<T, string>; value: T; onChange: (v: T) => void }) {
  const values = Object.keys(options) as T[];
  return <div style={{ display: 'flex' }}><Segmented items={values.map(v => options[v])} value={options[value]} onChange={label => onChange(values.find(v => options[v] === label)!)} /></div>;
}

function Field({ label, value, onChange, placeholder, secret, wide }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; secret?: boolean; wide?: boolean }) {
  return (
    <label className={`set-field${wide ? ' wide' : ''}`}>
      <span className="kk">{label}</span>
      <input className="fld" type={secret ? 'password' : 'text'} value={value} placeholder={placeholder} autoComplete="off" spellCheck={false} onChange={e => onChange(e.target.value)} />
    </label>
  );
}

const SECTIONS: { id: string; label: string; icon: IconName; hint: string }[] = [
  { id: 'Connection', label: 'Connection', icon: 'plug', hint: 'Where the plant data comes from' },
  { id: 'Appearance', label: 'Appearance', icon: 'sun', hint: 'Equipment drawings, theme and sound' },
  { id: 'Security', label: 'Security', icon: 'lock', hint: 'When a login locks' },
  { id: 'Water levels', label: 'Water levels', icon: 'drop', hint: 'Low-level alarm limits' },
  { id: 'Users', label: 'Users', icon: 'user', hint: 'Logins, rights and PIN' },
  { id: 'Activity log', label: 'Activity log', icon: 'file', hint: 'Who did what, and when' },
];
const DEVELOPER = { id: 'Developer', label: 'Developer', icon: 'wrench' as IconName, hint: 'Connection reset, logins reset and server' };
/** Settings screen body: a section menu on the left, the chosen section on the right. Saving needs an admin login. */
export function SettingsView() {
  const [tab, setTab] = useState('Connection');
  const developer = !!usePoll(paths.login).data?.developer;
  const sections = developer ? [...SECTIONS, DEVELOPER] : SECTIONS; // the developer login sees one more section
  const current = sections.find(x => x.id === tab) ?? sections[0];
  return (
    <div className="set-shell">
      <nav className="set-nav" aria-label="Settings sections">
        {sections.map(x => (
          <button key={x.id} type="button" className="set-nav-item" aria-current={current.id === x.id ? 'page' : undefined} onClick={() => setTab(x.id)}>
            <Icon name={x.icon} size={20} /><span>{x.label}</span>
          </button>
        ))}
      </nav>
      <div className="set-main">
        <header className="set-title"><h2>{current.label}</h2><span>{current.hint}</span></header>
        <div key={current.id} className="set-content tab-in">
          {current.id === 'Connection' ? <Connection /> : current.id === 'Appearance' ? <Appearance /> : current.id === 'Security' ? <Security /> : current.id === 'Users' ? <Users /> : current.id === 'Activity log' ? <ActivityLog /> : current.id === 'Developer' ? <Developer /> : <WaterLevels />}
        </div>
      </div>
    </div>
  );
}

/** The backend keeps the AWS keys in Windows Credential Manager; they are never sent back here. */
function Connection() {
  const status = usePoll(paths.status);
  const developer = !!usePoll(paths.login).data?.developer;
  const [saved, setSaved] = useState<AppSettings>();
  const [form, setForm] = useState<SettingsForm>();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ConnectionTest>();
  const [editing, setEditing] = useState(false);

  const show = (s: AppSettings) => { setSaved(s); setForm(toForm(s)); };
  // Load once the backend answers (it may still be starting when this page opens).
  const backendUp = !!status.data && !status.error;
  useEffect(() => { if (backendUp && !saved) settingsApi.load().then(show, e => setResult(failure(e))); }, [backendUp, saved]);

  const run = (job: () => Promise<ConnectionTest>) => {
    setBusy(true); setResult(undefined);
    job().catch(failure).then(setResult).finally(() => setBusy(false));
  };

  if (!form || !saved) return <div className="as" style={{ fontSize: 16 }}>{status.error?.status === 0 ? 'Backend not reachable' : 'Loading settings…'}</div>;

  const set = (change: Partial<SettingsForm>) => { setForm({ ...form, ...change }); setResult(undefined); };
  const aws = form.source === 'aws';
  const s = status.data;
  const open = developer && (editing || !isSetUp(saved)); // only the developer login changes the connection
  const online = backendUp && !!s?.plcOnline;
  const link = <Chip tone={!online ? 'bad' : s?.source === 'simulation' ? 'warn' : 'good'}>{!online ? 'Not connected' : s?.source === 'simulation' ? 'Simulation' : 'Connected'}</Chip>;
  return (
    <div className="set-cols">
      <Group title="Data source" right={link}
        foot={open ? (
          <>
            <ReportButton icon="check" disabled={busy} onClick={() => run(async () => { show(await settingsApi.save(form)); setEditing(false); return { ok: true, message: 'Saved' }; })}>Save</ReportButton>
            {aws && <button type="button" className="tdb" disabled={busy} onClick={() => run(() => settingsApi.test(form))}>Test connection</button>}
            {aws && form.signIn === 'access_key' && saved.savedKeyId && <button type="button" className="tdb" disabled={busy} onClick={() => run(async () => { show(await settingsApi.removeKeys()); return { ok: true, message: 'Keys removed from this PC' }; })}>Remove saved keys</button>}
            {isSetUp(saved) && <button type="button" className="tdb" onClick={() => { show(saved); setResult(undefined); setEditing(false); }}>Cancel</button>}
            <span role="status">{busy ? <span className="as">Please wait…</span> : result && <Chip tone={result.ok ? 'good' : 'bad'}>{result.message}</Chip>}</span>
          </>
        ) : (
          <>
            {developer && <button type="button" className="tdb" onClick={() => { setResult(undefined); setEditing(true); }}>Change connection</button>}
            <span role="status">{result && <Chip tone={result.ok ? 'good' : 'bad'}>{result.message}</Chip>}</span>
          </>
        )}>
        {!open && !developer && !isSetUp(saved) && <Row title="Not set up" hint="The connection to the plant is set by the developer." />}
        {!open && (
          <>
            <Row title="Connection" hint="How this PC reaches the plant"><Value>{SOURCES[saved.source]}{saved.source === 'aws' && ` · ${SIGN_INS[saved.signIn]}`}</Value></Row>
            {saved.source === 'aws' && <Row title="Thing name" hint="The PLC's name in AWS IoT"><Value>{saved.thingName}</Value></Row>}
          </>
        )}
        {open && (
          <>
            <Row title="Source" hint="Where the plant data is read from"><Choice options={CHOICES} value={form.source as 'aws' | 'plc'} onChange={source => set({ source })} /></Row>
            {aws && <Row title="AWS sign-in" hint="How this PC proves itself to AWS"><Choice options={SIGN_INS} value={form.signIn} onChange={signIn => set({ signIn })} /></Row>}
            {aws && (form.signIn === 'certificate' ? (
              <div className="set-form">
                <Field wide label="CERTIFICATE FOLDER" value={form.certificateFolder} onChange={v => set({ certificateFolder: v })} />
                <Field wide label="AWS IOT ADDRESS" value={form.endpoint} onChange={v => set({ endpoint: v })} placeholder="xxxx-ats.iot.ap-southeast-2.amazonaws.com" />
                <Field label="THING NAME" value={form.thingName} onChange={v => set({ thingName: v })} />
              </div>
            ) : (
              <div className="set-form">
                <Field label="ACCESS KEY ID" value={form.accessKeyId} onChange={v => set({ accessKeyId: v })} placeholder={saved.savedKeyId ? `Saved: ${saved.savedKeyId}` : 'AKIA…'} />
                <Field label="SECRET ACCESS KEY" secret value={form.secretAccessKey} onChange={v => set({ secretAccessKey: v })} placeholder={saved.savedKeyId ? 'Saved' : ''} />
                <Field label="REGION" value={form.region} onChange={v => set({ region: v })} />
                <Field label="THING NAME" value={form.thingName} onChange={v => set({ thingName: v })} />
              </div>
            ))}
            {form.source === 'plc' && <Row title="Direct PLC" hint="Reads the S7-1200 over the site network. The PLC address is set in Backend/.env." />}
          </>
        )}
      </Group>
      <Group title="Status">
        <Row title="Reading from" hint="What the app is using right now"><Value>{s ? SOURCES[s.source] : '—'}</Value></Row>
        <Row title="Last plant data" hint="Time since the PLC last sent values"><Value bad={!!s?.problem}>{s?.dataAgeS == null ? '—' : ago(s.dataAgeS)}</Value></Row>
        {s?.problem && <Row title="Problem" hint="Reported by the backend"><Value bad>{s.problem}</Value></Row>}
      </Group>
      {open && aws && <AwsGuide signIn={form.signIn} />}
    </div>
  );
}
