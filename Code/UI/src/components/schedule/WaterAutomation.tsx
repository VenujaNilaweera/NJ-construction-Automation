'use client';
import { useState } from 'react';
import type { DeviceSchedule, TimerDevice, TimerDraft, WaterTimer } from '@/lib/types';
import { ApiError, paths, timerApi } from '@/lib/api/client';
import { setPolled, usePoll } from '@/lib/api/usePoll';
import { Card, Chip, ReportButton, Toggle } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { EQUIPMENT, WaterAutomationDialog, daysText } from './WaterAutomationDialog';

type Editing = { device: TimerDevice; timer?: WaterTimer };

function Device({ device, data, onChange, onEdit }: { device: TimerDevice; data: DeviceSchedule; onChange: (job: Promise<unknown>) => void; onEdit: (t?: WaterTimer) => void }) {
  const word = EQUIPMENT[device];
  const none = data.timers.length === 0;
  const next = none ? 'No times set' : data.auto ? (data.next ? `Next: ${data.next}` : data.timers.some(t => t.on) ? 'Nothing planned' : 'No times switched on') : 'Automatic is off';
  return (
    <Card title={word.title.toUpperCase()} right={<span className="wt-auto"><span>{data.auto && !none ? 'Auto' : 'Off'}</span><Toggle checked={data.auto && !none} disabled={none} label={`${word.title} automatic`} onChange={auto => onChange(timerApi.setAuto(device, auto))} /></span>}>
      <div className="wt-next"><Icon name="clock" size={18} /><b>{next}</b>
        {data.auto && data.skipToday && <Chip tone="warn">Skipping today</Chip>}
        {data.auto && data.timers.some(t => t.on) && <button type="button" className="wt-link" onClick={() => onChange(timerApi.skipToday(device, !data.skipToday))}>{data.skipToday ? 'Undo skip' : 'Skip today'}</button>}
      </div>
      <div className={`wt-list${data.auto ? '' : ' dim'}`}>
        {none && <div className="as" style={{ margin: '4px 0 6px' }}>No times yet. Use "Schedule water automation" to add one.</div>}
        {data.timers.map(t => (
          <div key={t.id} className="wt-row">
            <Toggle checked={t.on} label={`Time ${t.start} to ${t.end}`} onChange={on => onChange(timerApi.change(device, t.id, { start: t.start, end: t.end, days: t.days, on }))} />
            <div className="wt-what"><b>{t.start} – {t.end}</b><span>{daysText(t.days)}</span></div>
            <button type="button" className="tdb sm" onClick={() => onEdit(t)}>Edit</button>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Schedule > Water automation: the server switches the pump and the garden valve by itself at these times. */
export function WaterAutomation() {
  const live = usePoll(paths.waterTimers);
  const [problem, setProblem] = useState<string>();
  const [editing, setEditing] = useState<Editing>();
  const data = live.data;
  if (!data) return <div className="as" style={{ fontSize: 16 }}>{live.error ? 'Backend not reachable' : 'Loading…'}</div>;

  const run = (job: Promise<unknown>) => {
    setProblem(undefined);
    job.then(() => timerApi.load()).then(d => { setPolled(paths.waterTimers, d); setEditing(undefined); }, (e: unknown) => setProblem(e instanceof ApiError ? e.message : String(e)));
  };
  const save = (device: TimerDevice, d: TimerDraft) => run(editing?.timer ? timerApi.change(device, editing.timer.id, d) : timerApi.add(device, d));
  const upcoming = (['pump', 'valve'] as const).flatMap(k => (data[k].auto && data[k].next ? [{ k, text: data[k].next as string }] : []));
  return (
    <>
      {problem && <div role="status" style={{ marginBottom: 14 }}><Chip tone="bad">{problem}</Chip></div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 470px', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {(['pump', 'valve'] as const).map(d => <Device key={d} device={d} data={data[d]} onChange={run} onEdit={t => setEditing({ device: d, timer: t })} />)}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <ReportButton icon="plus" style={{ justifyContent: 'center', height: 52 }} onClick={() => setEditing({ device: 'pump' })}>Schedule water automation</ReportButton>
          <Card title="NEXT UP" style={{ padding: '16px 20px' }}>
            {upcoming.length === 0 && <div className="as">Nothing planned.</div>}
            {upcoming.map(u => <div key={u.k} className="water-row" style={{ cursor: 'default', marginBottom: 8 }}><Icon name="drop" size={18} /><b>{EQUIPMENT[u.k].title}</b><span>{u.text}</span></div>)}
          </Card>
          <Card title="GOOD TO KNOW" style={{ padding: '16px 20px' }}>
            <div className="as" style={{ lineHeight: '22px' }}>The server PC switches by itself at these times, so it must stay on. A manual switch on the Water screen holds until the next start or stop time. Changing a time never switches anything at once.</div>
          </Card>
        </div>
      </div>
      {editing && <WaterAutomationDialog device={editing.device} timer={editing.timer} onClose={() => setEditing(undefined)} onSave={save}
        onDelete={editing.timer ? () => run(timerApi.remove(editing.device, editing.timer!.id)) : undefined} />}
    </>
  );
}
