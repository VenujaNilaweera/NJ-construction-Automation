'use client';
import { useMemo, useState } from 'react';
import type { EquipmentId, MaintenanceEvent } from '@/lib/types';
import { EQUIPMENT, iso, monthGrid, monthTitle, parse, weekDays, weekTitle } from '@/lib/dates';
import { Card, Chip, IconButton, ReportButton, Segmented } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { MaintenanceDialog } from './MaintenanceDialog';

const dvar = (e: EquipmentId) => `var(--c-${e})`;

function EventCard({ e }: { e: MaintenanceEvent }) {
  return (
    <div className="ev" style={{ ['--c' as string]: dvar(e.equipment) }}>
      <span className="bar" />
      <div style={{ flex: 1, minWidth: 0 }}><div className="as" style={{ margin: 0, fontVariantNumeric: 'tabular-nums' }}>{e.start}{e.end ? ` – ${e.end}` : ''}</div><div className="an" style={{ fontSize: 17 }}>{e.title}</div><div className="as">{[e.repeat, e.place].filter(Boolean).join(' · ')}</div></div>
      <IconButton icon="check" label="Mark done" size="sm" /><IconButton icon="clock" label="Reschedule" size="sm" />
    </div>
  );
}

/** Month calendar (left) + agenda side panel (right) + create dialog. Controlled by local state only. */
export function MaintenanceCalendar({ events, today }: { events: MaintenanceEvent[]; today: string }) {
  const t = parse(today);
  const [cursor, setCursor] = useState({ y: t.getFullYear(), m: t.getMonth() });
  const [selected, setSelected] = useState('2026-12-10');
  const [filter, setFilter] = useState<EquipmentId | 'all'>('all');
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'Month' | 'Week' | 'List'>('Month');
  const days = useMemo(() => monthGrid(cursor.y, cursor.m), [cursor]);
  const by = useMemo(() => { const m = new Map<string, MaintenanceEvent[]>(); events.filter(e => filter === 'all' || e.equipment === filter).forEach(e => m.set(e.date, [...(m.get(e.date) ?? []), e])); return m; }, [events, filter]);
  const week = useMemo(() => weekDays(parse(selected)), [selected]);
  // Month and List step by month; Week steps by 7 days (and keeps the month cursor in step).
  const move = (d: number) => {
    if (view === 'Week') { const n = new Date(parse(selected).getTime()); n.setDate(n.getDate() + 7 * d); setSelected(iso(n)); setCursor({ y: n.getFullYear(), m: n.getMonth() }); return; }
    setCursor(c => { const n = new Date(c.y, c.m + d, 1); return { y: n.getFullYear(), m: n.getMonth() }; });
  };
  const goToday = () => { setCursor({ y: t.getFullYear(), m: t.getMonth() }); setSelected(today); };
  const listDays = useMemo(() => Array.from(by.keys()).filter(k => { const d = parse(k); return d.getFullYear() === cursor.y && d.getMonth() === cursor.m; }).sort(), [by, cursor]);
  const unit = view === 'Week' ? 'week' : 'month';
  const overdue = events.filter(e => e.overdue);
  const upcoming = events.filter(e => e.date > today && !e.overdue).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 2);
  const dayEvents = by.get(selected) ?? [];
  const sel = parse(selected);

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 470px', gridTemplateRows: 'minmax(0,1fr)', gap: 20, flex: 1, minHeight: 0 }}>
        <Card style={{ padding: '18px 22px', minHeight: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, height: 48 }}>
            <div className="an" style={{ fontSize: 26, minWidth: 230 }}>{view === 'Week' ? weekTitle(week) : monthTitle(cursor.y, cursor.m)}</div>
            <IconButton icon="left" label={`Previous ${unit}`} onClick={() => move(-1)} /><IconButton icon="right" label={`Next ${unit}`} onClick={() => move(1)} />
            <button className="tdb" onClick={goToday}>Today</button>
            <span style={{ flex: 1 }} /><Segmented items={['Month', 'Week', 'List'] as const} value={view} onChange={setView} />
          </div>
          <div style={{ display: 'flex', gap: 8, margin: '12px 0', flexWrap: 'wrap' }}>
            <button className={`fc ${filter === 'all' ? 'fa' : ''}`} onClick={() => setFilter('all')}>All equipment</button>
            {(Object.keys(EQUIPMENT) as EquipmentId[]).map(k => <button key={k} className={`fc ${filter === k ? 'fa' : ''}`} onClick={() => setFilter(k)}><i style={{ background: dvar(k) }} />{EQUIPMENT[k]}</button>)}
          </div>
          {view === 'List' ? (
            <div className="scroll-list" style={{ flex: 1, minHeight: 0 }}>
              {listDays.length === 0 && <div className="as">Nothing scheduled in {monthTitle(cursor.y, cursor.m)}.</div>}
              {listDays.map(k => (
                <div key={k} style={{ marginBottom: 14 }}>
                  <div className="kk" style={{ margin: '4px 0 8px', color: k === today ? 'var(--acc)' : undefined }}>{parse(k).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}{k === today ? ' · TODAY' : ''}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{(by.get(k) ?? []).map(e => <EventCard key={e.id} e={e} />)}</div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="wkh">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d}>{d}</span>)}</div>
              <div className="cg2" style={{ ['--rows' as string]: view === 'Week' ? 1 : days.length / 7 }}>
                {(view === 'Week' ? week : days).map(d => {
                  const k = iso(d); const ev = by.get(k) ?? []; const wk = view === 'Week';
                  return (
                    <button key={k} onClick={() => setSelected(k)} className={`cl ${wk ? 'wk' : ''} ${!wk && d.getMonth() !== cursor.m ? 'om' : ''} ${k === today ? 'tdy' : ''} ${k === selected ? 'sel' : ''}`}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><span className="dnum">{d.getDate()}</span>{wk ? <span className="mo" style={{ color: 'var(--mut)' }}>{d.toLocaleDateString('en-GB', { month: 'short' })}</span> : ev.length > 2 && <span className="mo">+{ev.length - 2} more</span>}</div>
                      {(wk ? ev : ev.slice(0, 2)).map(e => wk
                        ? <div key={e.id} className={`pl wk ${e.overdue ? 'ov' : ''}`} style={{ ['--c' as string]: dvar(e.equipment) }}><b>{e.start}{e.end ? ` – ${e.end}` : ''}</b><span>{e.title}</span>{e.place && <i>{e.place}</i>}</div>
                        : <div key={e.id} className={`pl ${e.overdue ? 'ov' : ''}`} style={{ ['--c' as string]: dvar(e.equipment) }}><b>{e.start}</b>{EQUIPMENT[e.equipment]}</div>)}
                      {wk && ev.length === 0 && <span className="as" style={{ margin: 'auto', opacity: 0.6 }}>Free</span>}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </Card>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0, minHeight: 0 }}>
          <ReportButton icon="plus" style={{ justifyContent: 'center', height: 52 }} onClick={() => setOpen(true)}>Schedule maintenance</ReportButton>
          {overdue.length > 0 && (
            <Card title="OVERDUE" right={<Chip tone="bad">{overdue.length}</Chip>} style={{ padding: '16px 20px' }}>
              {overdue.map(e => <div key={e.id} className="ev ovd" style={{ ['--c' as string]: dvar(e.equipment) }}><span className="bar" /><div style={{ flex: 1 }}><div className="as" style={{ margin: 0 }}>Due {parse(e.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · {e.start}</div><div className="an" style={{ fontSize: 17 }}>{e.title}</div></div><Chip tone="bad">Overdue</Chip><IconButton icon="check" label="Mark done" size="sm" /></div>)}
            </Card>
          )}
          <Card title={sel.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase().replace(',', '')} right={<span className="as">{dayEvents.length} task{dayEvents.length === 1 ? '' : 's'}</span>} style={{ padding: '16px 20px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{dayEvents.length ? dayEvents.map(e => <EventCard key={e.id} e={e} />) : <div className="as">Nothing scheduled.</div>}</div>
          </Card>
          <Card title="UPCOMING" style={{ padding: '16px 20px', flex: 1, minHeight: 0 }}>
            <div className="scroll-list" style={{ flex: 1, minHeight: 0 }}>
            {upcoming.map(e => { const d = parse(e.date); return (
              <div className="upr" key={e.id}><span className="dbx">{d.toLocaleDateString('en-GB', { weekday: 'short' })}<b>{d.getDate()}</b></span><div style={{ flex: 1 }}><div className="an" style={{ fontSize: 16 }}>{e.title}</div><div className="as">{e.start} · {e.repeat ?? 'One-off'}</div></div><i className="dot" style={{ background: dvar(e.equipment) }} /></div>
            ); })}
            </div>
          </Card>
        </div>
      </div>
      {open && <MaintenanceDialog events={events} initialDate={selected} today={today} onClose={() => setOpen(false)} onSave={() => setOpen(false)} />}
    </>
  );
}
