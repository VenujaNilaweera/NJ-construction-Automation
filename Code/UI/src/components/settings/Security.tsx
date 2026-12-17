'use client';
import { useEffect, useState } from 'react';
import type { ConnectionTest } from '@/lib/types';
import { ApiError, settingsApi } from '@/lib/api/client';
import { Chip } from '@/components/ui/primitives';
import { Group, Row } from './parts';

const failure = (e: unknown): ConnectionTest => ({ ok: false, message: e instanceof ApiError ? e.message : String(e) });
/** minutes -> label. 0 = the login stays until the user logs out. */
const CHOICES: [number, string][] = [[5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 hour'], [240, '4 hours'], [480, '8 hours'], [1440, '1 day'], [0, 'Never']];

/** Settings > Security: how long a login stays open without use. Changing it needs an admin login. */
export function Security() {
  const [minutes, setMinutes] = useState<number>();
  const [result, setResult] = useState<ConnectionTest>();
  useEffect(() => { settingsApi.lockTime().then(r => setMinutes(r.minutes), e => setResult(failure(e))); }, []);

  const choose = (m: number) => {
    const before = minutes;
    setMinutes(m); setResult(undefined);
    settingsApi.saveLockTime(m).then(() => setResult({ ok: true, message: 'Saved' }), e => { setMinutes(before); setResult(failure(e)); });
  };
  if (minutes === undefined) return <div className="as" style={{ fontSize: 16 }}>{result?.message ?? 'Loading…'}</div>;
  return (
    <Group title="Login lock" right={result && <span role="status"><Chip tone={result.ok ? 'good' : 'bad'}>{result.message}</Chip></span>}>
      <div className="sr">
        <div className="sr-text"><b>Lock a login after</b><span>Time without any use. Then the PIN is asked again before the next control. Looking at screens never needs a login.</span></div>
      </div>
      <div className="lock-grid" role="radiogroup" aria-label="Lock a login after">
        {CHOICES.map(([m, label]) => (
          <button key={m} type="button" role="radio" aria-checked={minutes === m} className="lock-opt" onClick={() => choose(m)}>{label}</button>
        ))}
      </div>
      <Row title="Closing the app" hint="Closing the window does not log anyone out. The login lasts for the time above, and 'Never' keeps it until the user logs out." />
      <Row title="Alarms" hint="Answering an alarm never needs a login, whatever is set here." />
    </Group>
  );
}
