'use client';
import { useMemo, useState } from 'react';
import { usePopupMotion } from '@/lib/motion';
import type { EquipmentId, MaintenanceDraft, MaintenanceEvent } from '@/lib/types';
import { EQUIPMENT, iso, monthGrid, monthTitle, parse } from '@/lib/dates';
import { IconButton, ReportButton } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';

/** Create/edit dialog: mini calendar on the left, details on the right. Calls onSave with a plain draft object. */
export function MaintenanceDialog({ events, initialDate, today, job, onClose, onSave, onDelete }: { events: MaintenanceEvent[]; initialDate: string; today: string; /** set when changing an existing job */ job?: MaintenanceEvent; onClose: () => void; onSave: (d: MaintenanceDraft) => void; onDelete?: () => void }) {
  const [d, setD] = useState<MaintenanceDraft>(job
    ? { date: job.date, equipment: job.equipment, task: job.title, start: job.start, end: job.end ?? '', repeat: job.repeat ?? 'Does not repeat', remind: job.remind || 'None', notes: job.notes ?? '' }
    : { date: initialDate, equipment: 'gen', task: 'Generator Maintenance', start: '09:00', end: '11:00', repeat: 'Does not repeat', remind: '1 day before', notes: '' });
  const [cur, setCur] = useState(() => { const x = parse(initialDate); return { y: x.getFullYear(), m: x.getMonth() }; });
  const days = useMemo(() => monthGrid(cur.y, cur.m), [cur]);
  const dots = (k: string) => events.filter(e => e.date === k).slice(0, 3);
  const move = (n: number) => setCur(c => { const x = new Date(c.y, c.m + n, 1); return { y: x.getFullYear(), m: x.getMonth() }; });
  const set = <K extends keyof MaintenanceDraft>(k: K, v: MaintenanceDraft[K]) => setD(p => ({ ...p, [k]: v }));
  const others = events.filter(e => e.date === d.date).length;
  const back = usePopupMotion();
  return (
    <div className="scrim" ref={back} onClick={onClose}>
      <div className="dlg" role="dialog" aria-modal aria-label="Schedule maintenance" onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '22px 28px', borderBottom: '1px solid var(--line)' }}>
          <div className="dti"><Icon name="wrench" size={24} /></div>
          <div><div className="an" style={{ fontSize: 22 }}>Schedule maintenance</div><div className="as">Pick a date, then set the time and repeat</div></div>
          <span style={{ marginLeft: 'auto' }}><IconButton icon="x" label="Close" onClick={onClose} /></span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '380px 1fr', flex: 1, minHeight: 0 }}>
          <div style={{ padding: '22px 28px', borderRight: '1px solid var(--line)' }}>
            <div className="kk" style={{ marginBottom: 12 }}>DATE</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}><div className="an" style={{ fontSize: 18, flex: 1 }}>{monthTitle(cur.y, cur.m)}</div><IconButton icon="left" label="Previous month" size="sm" onClick={() => move(-1)} /><IconButton icon="right" label="Next month" size="sm" onClick={() => move(1)} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4, textAlign: 'center' }}>
              {'MTWTFSS'.split('').map((c, i) => <span className="mw" key={i}>{c}</span>)}
              {days.map(x => { const k = iso(x); return (
                <button key={k} className={`mc2 ${x.getMonth() !== cur.m ? 'om' : ''} ${k === today ? 'tdy' : ''} ${k === d.date ? 'msel' : ''}`} onClick={() => set('date', k)}>
                  <b>{x.getDate()}</b><s>{dots(k).map(e => <i key={e.id} style={{ background: `var(--c-${e.equipment})` }} />)}</s>
                </button>); })}
            </div>
            <div className="as" style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 8 }}><i className="dot" style={{ background: `var(--c-${d.equipment})` }} />{parse(d.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · {others ? `${others} other task${others > 1 ? 's' : ''} that day` : 'no other tasks that day'}</div>
          </div>
          <div style={{ padding: '22px 28px', display: 'flex', flexDirection: 'column', gap: 18, overflow: 'auto' }}>
            <div><div className="kk" style={{ marginBottom: 10 }}>EQUIPMENT</div><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{(Object.keys(EQUIPMENT) as EquipmentId[]).map(k => <button key={k} className={`fc ${d.equipment === k ? 'fa' : ''}`} onClick={() => { set('equipment', k); set('task', `${EQUIPMENT[k]} Maintenance`); }}><i style={{ background: `var(--c-${k})` }} />{EQUIPMENT[k]}</button>)}</div></div>
            <div><div className="kk" style={{ marginBottom: 10 }}>TASK</div><input className="fld" style={{ width: '100%' }} value={d.task} onChange={e => set('task', e.target.value)} /></div>
            <div><div className="kk" style={{ marginBottom: 10 }}>TIME</div><div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><input type="time" className="fld" value={d.start} onChange={e => set('start', e.target.value)} /><span className="as">to</span><input type="time" className="fld" value={d.end} onChange={e => set('end', e.target.value)} /></div></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div><div className="kk" style={{ marginBottom: 10 }}>REPEAT</div><select className="fld" style={{ width: '100%' }} value={d.repeat} onChange={e => set('repeat', e.target.value)}>{['Does not repeat', 'Every 2 weeks', 'Every 1 month', 'Every 3 months', 'Every 6 months'].map(o => <option key={o}>{o}</option>)}</select></div>
              <div><div className="kk" style={{ marginBottom: 10 }}>REMIND ME</div><select className="fld" style={{ width: '100%' }} value={d.remind} onChange={e => set('remind', e.target.value)}>{['None', '1 hour before', '1 day before', '1 week before'].map(o => <option key={o}>{o}</option>)}</select></div>
            </div>
            <div><div className="kk" style={{ marginBottom: 10 }}>NOTES</div><textarea className="fld" style={{ width: '100%', height: 84, paddingTop: 12, fontWeight: 500, resize: 'none' }} placeholder="Optional notes for the technician" value={d.notes} onChange={e => set('notes', e.target.value)} /></div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '18px 28px', borderTop: '1px solid var(--line)' }}>
          <span className="as" style={{ flex: 1 }}>A repeating job gets its next date when you mark it done</span>
          {job && onDelete && <button className="sbtn" style={{ margin: 0, width: 120, justifyContent: 'center', color: 'var(--bad)' }} onClick={onDelete}>Delete</button>}
          <button className="sbtn" style={{ margin: 0, width: 120, justifyContent: 'center' }} onClick={onClose}>Cancel</button>
          <ReportButton icon="check" style={{ width: 200, justifyContent: 'center' }} onClick={() => d.task.trim() && d.start && onSave(d)}>{job ? 'Save changes' : 'Save maintenance'}</ReportButton>
        </div>
      </div>
    </div>
  );
}
