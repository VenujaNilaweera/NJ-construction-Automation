'use client';
import { useEffect, useState } from 'react';
import type { ConnectionTest, DeveloperInfo } from '@/lib/types';
import { ApiError, developerApi, paths } from '@/lib/api/client';
import { refresh, usePoll } from '@/lib/api/usePoll';
import { Chip, Toggle } from '@/components/ui/primitives';
import { Group, Row, Value } from './parts';

const failure = (e: unknown): ConnectionTest => ({ ok: false, message: e instanceof ApiError ? e.message : String(e) });

/** A button that asks once more before it does something that cannot be taken back. */
function Danger({ label, sure, onConfirm, disabled }: { label: string; sure: string; onConfirm: () => void; disabled?: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className="tdb danger" disabled={disabled} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span className="danger-ask" role="alert">
      <button type="button" className="tdb danger solid" onClick={() => { setAsking(false); onConfirm(); }}>{sure}</button>
      <button type="button" className="tdb" onClick={() => setAsking(false)}>Cancel</button>
    </span>
  );
}

/** Settings > Developer. Only the developer login sees this. */
export function Developer() {
  const [info, setInfo] = useState<DeveloperInfo>();
  const [result, setResult] = useState<ConnectionTest>();
  const [busy, setBusy] = useState(false);
  const load = () => developerApi.info().then(setInfo, e => setResult(failure(e)));
  const status_ = usePoll(paths.status).data; // the test switch turns itself off, so it is read from the server
  useEffect(() => { void load(); }, []);

  const run = (job: () => Promise<unknown>, done: string) => {
    setBusy(true); setResult(undefined);
    job().then(() => { setResult({ ok: true, message: done }); void refresh(paths.login); void load(); }, e => setResult(failure(e))).finally(() => setBusy(false));
  };
  const status = <span role="status">{result && <Chip tone={result.ok ? 'good' : 'bad'}>{result.message}</Chip>}</span>;
  return (
    <div className="set-cols">
      <Group title="Reset" right={status}>
        <Row title="Connection" hint="Forgets the saved connection and the AWS keys. Cloud or local is chosen again in Settings > Connection, as on the first start.">
          <Danger label="Reset connection" sure="Yes, reset it" disabled={busy} onConfirm={() => run(developerApi.resetConnection, 'Connection reset. Set it again in Connection.')} />
        </Row>
        <Row title="Water meter history" hint="Deletes the saved daily totals before today, so cumulative, month and yesterday start again. Today's litres come straight from the PLC and are kept.">
          <Danger label="Reset water history" sure="Yes, delete it" disabled={busy} onConfirm={() => run(developerApi.resetWater, 'Water history deleted. Today is kept.')} />
        </Row>
        <Row title="All logins" hint="Deletes every user, admin and PIN on this PC. The first admin is created again at the next log in. Phones need a new connection file.">
          <Danger label="Reset all logins" sure="Yes, delete all" disabled={busy} onConfirm={() => run(developerApi.resetLogins, 'All logins deleted. Create the first admin again.')} />
        </Row>
        <Row title="Server" hint="Stops the server. It starts again by itself after a few seconds when it was started from the Start NJ Automation shortcut.">
          <Danger label="Restart server" sure="Yes, restart" disabled={busy} onConfirm={() => run(developerApi.restart, 'Restarting. This screen reconnects in a few seconds.')} />
        </Row>
      </Group>
      <Group title="Testing">
        <Row title="Send while the PLC is offline" hint="For testing on the AWS shadow without the PLC. Your clicks are written to desired and reported, as if a device had done it (pretend values). Off after 1 hour; turning it off removes the waiting commands.">
          <Toggle checked={!!status_?.testSend} disabled={busy || status_?.source !== 'aws'} label="Send while the PLC is offline"
            onChange={on => run(() => developerApi.testSend(on).then(() => refresh(paths.status)), on ? 'Test sending is on for 1 hour' : 'Test sending is off')} />
        </Row>
        {status_ && status_.source !== 'aws' && <Row title="Not available" hint="This needs the AWS cloud connection. Choose it in Settings > Connection." />}
      </Group>
      <Group title="This server">
        {!info && <div className="as" style={{ padding: '14px 0' }}>Loading…</div>}
        {info && (
          <>
            <Row title="Reading from" hint="Data source and AWS thing"><Value>{info.source}{info.source === 'aws' ? ` · ${info.thingName}` : ''}</Value></Row>
            <Row title="Recording to the database"><Value bad={!info.recording}>{info.recording ? 'On' : 'Off'}</Value></Row>
            <Row title="Users" hint={info.loginFileDamaged ? 'The login file is damaged' : 'Accounts in the list'}><Value bad={info.loginFileDamaged}>{info.users}</Value></Row>
            <Row title="Data folder" hint={info.dataFolder} />
            <Row title="Backend folder" hint={info.backendFolder} />
            <Row title="Python" hint={info.system}><Value>{info.python}</Value></Row>
          </>
        )}
      </Group>
    </div>
  );
}
