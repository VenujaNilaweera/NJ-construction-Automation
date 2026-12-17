'use client';
import { useState } from 'react';
import { usePopupMotion } from '@/lib/motion';
import type { TimerDevice, TimerDraft } from '@/lib/types';
import { IconButton, ReportButton, Toggle } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { TimeWheel } from '@/components/ui/TimeWheel';

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const PRESETS: [string, number[]][] = [['Every day', [0, 1, 2, 3, 4, 5, 6]], ['Weekdays', [0, 1, 2, 3, 4]], ['Weekend', [5, 6]]];
export const EQUIPMENT: Record<TimerDevice, { title: string; on: string; off: string; hint: string }> = {
  pump: { title: 'Water pump', on: 'starts', off: 'stops', hint: 'The pump is not started while it has tripped or the sump is low.' },
  valve: { title: 'Garden valve', on: 'opens', off: 'closes', hint: 'For watering the garden at the same time every day.' },
};
const same = (a: number[], b: number[]) => a.length === b.length && a.every((d, i) => d === b[i]);
export const daysText = (days: number[]) => PRESETS.find(([, p]) => same(p, days))?.[0] ?? days.map(d => DAYS[d]).join(', ');

/** Create / change one automatic time, in the same popup style as Schedule maintenance. */
export function WaterAutomationDialog({ device: first, timer, onClose, onSave, onDelete }: {
  device: TimerDevice; /** set when changing an existing time: the equipment cannot be changed then */ timer?: TimerDraft & { id: string };
  onClose: () => void; onSave: (device: TimerDevice, d: TimerDraft) => void; onDelete?: () => void;
}) {
  const [device, setDevice] = useState<TimerDevice>(first);
  const [d, setD] = useState<TimerDraft>(timer ?? { start: '06:00', end: '08:00', days: [0, 1, 2, 3, 4, 5, 6], on: true });
  const back = usePopupMotion();
  const word = EQUIPMENT[device];
  const toggle = (day: number) => setD({ ...d, days: d.days.includes(day) ? d.days.filter(x => x !== day) : [...d.days, day].sort() });
  const ok = d.start !== d.end && d.days.length > 0;
  const past = d.end < d.start;
  return (
    <div className="scrim" ref={back} onClick={onClose}>
      <div className="dlg" role="dialog" aria-modal aria-label="Water automation" onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '22px 28px', borderBottom: '1px solid var(--line)' }}>
          <div className="dti"><Icon name="drop" size={24} /></div>
          <div><div className="an" style={{ fontSize: 22 }}>Water automation</div><div className="as">Switch the pump or the garden valve by itself</div></div>
          <span style={{ marginLeft: 'auto' }}><IconButton icon="x" label="Close" onClick={onClose} /></span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '470px 1fr', flex: 1, minHeight: 0 }}>
          <div style={{ padding: '22px 28px', borderRight: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="kk">TIME</div>
            <div className="wa-wheels">
              <div><div className="kk" style={{ marginBottom: 8 }}>{word.on.toUpperCase()} AT</div><TimeWheel label={`${word.on} at`} value={d.start} onChange={start => setD(p => ({ ...p, start }))} /></div>
              <div><div className="kk" style={{ marginBottom: 8 }}>{word.off.toUpperCase()} AT</div><TimeWheel label={`${word.off} at`} value={d.end} onChange={end => setD(p => ({ ...p, end }))} /></div>
            </div>
            {past && <div className="as" style={{ margin: 0 }}>It stops after midnight, on the next day.</div>}
          </div>
          <div style={{ padding: '22px 28px', display: 'flex', flexDirection: 'column', gap: 22, overflow: 'auto' }}>
            <div>
              <div className="kk" style={{ marginBottom: 10 }}>EQUIPMENT</div>
              <div style={{ display: 'flex', gap: 8 }}>
                {(Object.keys(EQUIPMENT) as TimerDevice[]).map(k => <button key={k} type="button" className={`fc ${device === k ? 'fa' : ''}`} disabled={!!timer && k !== device} onClick={() => setDevice(k)}><i style={{ background: 'var(--info)' }} />{EQUIPMENT[k].title}</button>)}
              </div>
            </div>
            <div>
              <div className="kk" style={{ marginBottom: 10 }}>REPEAT ON</div>
              <div className="wt-days" role="group" aria-label="Days">
                {DAYS.map((name, i) => <button key={name} type="button" className="wt-day" aria-pressed={d.days.includes(i)} onClick={() => toggle(i)}>{name}</button>)}
              </div>
              <div className="wt-presets">{PRESETS.map(([label, days]) => <button key={label} type="button" className="wt-link" onClick={() => setD({ ...d, days })}>{label}</button>)}</div>
            </div>
            <div className="wa-sum">
              <Icon name="clock" size={20} />
              <span>{ok ? <>The {word.title.toLowerCase()} <b>{word.on} at {d.start}</b> and <b>{word.off} at {d.end}</b>, {d.days.length === 7 ? 'every day' : `on ${daysText(d.days)}`}.</> : 'Choose two different times and at least one day.'}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Toggle checked={d.on} onChange={on => setD({ ...d, on })} label="This time is on" /><span className="as" style={{ margin: 0 }}>{d.on ? 'This time is on' : 'This time is off. It is kept, but does nothing'}</span>
            </div>
            <div className="as" style={{ margin: 0 }}>{word.hint}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '18px 28px', borderTop: '1px solid var(--line)' }}>
          <span className="as" style={{ flex: 1 }}>Saving never switches anything at once. It works from the next start or stop time.</span>
          {timer && onDelete && <button className="sbtn" style={{ margin: 0, width: 120, justifyContent: 'center', color: 'var(--bad)' }} onClick={onDelete}>Delete</button>}
          <button className="sbtn" style={{ margin: 0, width: 120, justifyContent: 'center' }} onClick={onClose}>Cancel</button>
          <ReportButton icon="check" style={{ width: 200, justifyContent: 'center' }} disabled={!ok} onClick={() => ok && onSave(device, d)}>{timer ? 'Save changes' : 'Save automation'}</ReportButton>
        </div>
      </div>
    </div>
  );
}
