'use client';
import { useEffect, useState } from 'react';
import type { ConnectionTest } from '@/lib/types';
import { ApiError, paths, settingsApi } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';
import { Chip, ReportButton } from '@/components/ui/primitives';
import { Group, Row } from './parts';

const failure = (e: unknown): ConnectionTest => ({ ok: false, message: e instanceof ApiError ? e.message : String(e) });
const LIMITS = { tank: { max: 1.2, step: 0.05, unit: 'm' }, sump: { max: 100, step: 5, unit: '%' } };

function Minimum({ kind, value, onChange, label }: { kind: keyof typeof LIMITS; value: string; onChange: (v: string) => void; label: string }) {
  const { max, step, unit } = LIMITS[kind];
  return (
    <>
      <input className="fld num" type="number" min={0} max={max} step={step} value={value} aria-label={label} onChange={e => onChange(e.target.value)} />
      <span className="unit">{unit}</span>
    </>
  );
}

/** Settings > Water levels: the minimum levels, below which the low-level alarms raise. */
export function WaterLevels() {
  const water = usePoll(paths.water).data;
  const [form, setForm] = useState<{ tank: string; sump: string }>();
  const [result, setResult] = useState<ConnectionTest>();

  useEffect(() => { settingsApi.limits().then(l => setForm({ tank: String(l.tankMinM), sump: String(l.sumpMinPct) }), e => setResult(failure(e))); }, []);

  if (!form) return <div className="as" style={{ fontSize: 16 }}>{result?.message ?? 'Loading…'}</div>;
  const set = (change: Partial<typeof form>) => { setForm({ ...form, ...change }); setResult(undefined); };
  const save = () => {
    const tankMinM = Number(form.tank), sumpMinPct = Number(form.sump);
    if (form.tank === '' || form.sump === '' || !(tankMinM >= 0 && tankMinM <= LIMITS.tank.max) || !(sumpMinPct >= 0 && sumpMinPct <= LIMITS.sump.max)) {
      setResult({ ok: false, message: 'Enter a number inside the range shown' });
      return;
    }
    settingsApi.saveLimits({ tankMinM, sumpMinPct }).then(() => setResult({ ok: true, message: 'Saved' }), e => setResult(failure(e)));
  };
  const level = water?.tank.levelM, fill = water?.sump.fill;
  return (
    <Group title="Low level alarms" foot={<><ReportButton icon="check" onClick={save}>Save</ReportButton><span role="status">{result && <Chip tone={result.ok ? 'good' : 'bad'}>{result.message}</Chip>}</span></>}>
      <Row title="Overhead tank" hint={`Alarm below this level, 0 to ${LIMITS.tank.max} m. Now: ${level == null ? 'no value' : `${level.toFixed(2)} m`}.`}>
        <Minimum kind="tank" value={form.tank} onChange={tank => set({ tank })} label="Overhead tank minimum level" />
      </Row>
      <Row title="Water sump" hint={`Alarm below this level, 0 to ${LIMITS.sump.max} %. Now: ${fill == null ? 'no value' : `${Math.round(fill * 100)} %`}.`}>
        <Minimum kind="sump" value={form.sump} onChange={sump => set({ sump })} label="Water sump minimum level" />
      </Row>
      <Row title="How it works" hint="The alarm raises below the minimum and clears just above it, so it does not flicker. Set 0 to switch one off." />
    </Group>
  );
}
