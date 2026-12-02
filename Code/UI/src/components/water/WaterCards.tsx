'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSimulatedFeedback } from '@/lib/useFeedback';
import { useAlarms } from '@/lib/alarmStore';
import type { PumpState, TankState, ValveState, WaterMeterState } from '@/lib/types';
import { Card, Chip, KV, Toggle, ActionButton } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { EquipmentArt } from '@/components/ui/EquipmentArt';

const Eq = ({ src, alt, w, h, apply, k = '' }: { src: string; alt: string; w: number | string; h: number | string; apply?: (s: SVGSVGElement) => void; k?: string }) =>
  <div className="slot" style={{ width: w, height: h }}><EquipmentArt src={src} label={alt} apply={apply} applyKey={k} /></div>;

/* Drive the drawings' tagged parts. CONFIRMED feedback only: the toggles are commands and never move these. */
const part = (s: SVGSVGElement, n: string) => s.querySelector<SVGElement>(`[data-part="${n}"]`);
const TANK_BOTTOM = 239, TANK_FULL_H = 177.3, TANK_DRAWN_Y = 91.26;
const tankLevel = (frac: number) => (s: SVGSVGElement) => {
  const y = TANK_BOTTOM - TANK_FULL_H * Math.min(1, Math.max(0, frac)); const w = part(s, 'water'); const f = part(s, 'surface');
  if (w) { w.style.y = `${y}px`; w.style.height = `${TANK_BOTTOM - y}px`; }
  if (f) f.style.transform = `translateY(${y - TANK_DRAWN_Y}px)`;
};
/** Rotor spins while the pump is confirmed running. LED: green running, red tripped, amber while a command is pending. */
const pumpArt = (running: boolean, tripped: boolean, pending: boolean) => (s: SVGSVGElement) => {
  part(s, 'rotor')?.classList.toggle('eq-spin', running);
  const led = part(s, 'status'); if (led) led.style.fill = tripped ? 'var(--bad)' : pending ? 'var(--lx-pend)' : running ? 'var(--good)' : '';
};
/** Handle lies along the pipe and the gate lifts out of the bore when the valve is confirmed open. */
const valveArt = (open: boolean) => (s: SVGSVGElement) => {
  const h = part(s, 'handle'); const g = part(s, 'gate');
  if (h) h.style.transform = `rotate(${open ? 0 : 90}deg)`;
  if (g) g.style.transform = `translateY(${open ? -42 : 0}px)`;
};
const meterArt = (cumulativeL: string) => (s: SVGSVGElement) => {
  const t = part(s, 'total'); const n = Math.floor(parseFloat(cumulativeL.replace(/,/g, '')));
  if (t && Number.isFinite(n)) t.textContent = String(n);
};

export function TankCard({ tank }: { tank: TankState }) {
  const pct = Math.round((tank.levelM / tank.capacityM) * 100);
  return (
    <Card title="OVERHEAD WATER TANK" right={<Chip tone="good">{tank.label}</Chip>}>
      <div style={{ display: 'flex', gap: 18, flex: 1, minHeight: 0, alignItems: 'center' }}>
        <Eq src="/equipment/overhead-tank.svg" alt="Overhead tank" w={162} h={228} apply={tankLevel(tank.levelM / tank.capacityM)} k={String(pct)} />
        <div style={{ display: 'flex', gap: 8, height: 228, flex: 'none' }}>
          <div style={{ width: 30, height: '100%', borderRadius: 15, background: 'var(--line)', position: 'relative', overflow: 'hidden' }}><div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${pct}%`, borderRadius: 15, background: '#4F9BFF' }} /></div>
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: 12, color: 'var(--mut)', fontWeight: 600, padding: '2px 0' }}><span>{tank.capacityM} m</span><span>0 m</span></div>
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6 }}>
          <div className="kk">WATER LEVEL</div><div className="big">{tank.levelM.toFixed(1)}<i>m</i></div><div style={{ fontSize: 15, color: 'var(--mut2)' }}>of {tank.capacityM} m capacity</div>
        </div>
      </div>
    </Card>
  );
}
/** The left part opens the Schedule page; the switch on the right only turns the schedule on/off (it is not inside the link). */
const ScheduleLink = ({ enabled, onChange, blocked }: { enabled: boolean; onChange: (v: boolean) => void; blocked?: boolean }) => (
  <div className="sbtn sbtn-sched">
    <Link className="sched-go" href="/schedule/"><Icon name="cal" size={18} />Schedule</Link>
    <span style={{ fontSize: 16, color: 'var(--mut2)', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 10 }}>{blocked ? 'Blocked by trip' : enabled ? 'Enabled' : 'Disabled'}<Toggle checked={enabled && !blocked} disabled={blocked} onChange={onChange} label="Schedule enabled" /></span>
  </div>
);
const Pend = ({ children }: { children: React.ReactNode }) => <b style={{ color: 'var(--lx-pend)', fontWeight: 700 }}>{children}</b>;
export function PumpCard({ pump }: { pump: PumpState }) {
  // Confirmed state (feedback) drives the chip and status; the toggle is only the command.
  const fb = useSimulatedFeedback(pump.running); const [sch, setSch] = useState(pump.scheduleEnabled);
  const run = fb.confirmed; const { items } = useAlarms();
  const tripped = items.find(i => i.id === 'pump')?.active ?? pump.tripAlarm; // shared alarm state: follows the motor contactor input, clears by itself
  // INTERLOCK: a pump trip stops the pump, cancels any start in flight and blocks every way of starting it
  // (the command switch and the schedule) until the trip is cleared at the motor starter.
  useEffect(() => { if (tripped) fb.reset(false); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripped]);
  return (
    <Card title="WATER PUMP" className={tripped ? 'tripped' : ''} right={tripped ? <Chip tone="bad">Tripped</Chip> : fb.pending ? <Chip tone="warn">{fb.commanded ? 'Starting…' : 'Stopping…'}</Chip> : <Chip tone={run ? 'good' : 'warn'}>{run ? 'Running' : 'Off'}</Chip>}>
      <div style={{ display: 'flex', gap: 22 }}>
        <Eq src="/equipment/water-pump.svg" alt="Water pump" w={190} h={114} apply={pumpArt(run, tripped, fb.pending)} k={`${run}|${tripped}|${fb.pending}`} />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}><div className="kk">PUMP TRIP ALARM</div><div style={{ marginTop: 8 }}><Chip tone={tripped ? 'bad' : 'info'}>{tripped ? 'Tripped' : 'Normal'}</Chip></div></div>
      </div>
      {tripped && <div className="trip-note" role="alert"><Icon name="alarm" size={18} /><span><b>Pump tripped.</b> It cannot be started while the motor contactor reports a trip. <Link href="/alarms/#alarm-pump" style={{ color: 'inherit', fontWeight: 700 }}>View alarm →</Link></span></div>}
      <div style={{ marginTop: tripped ? 10 : 16 }}><KV label="On/Off status">{fb.pending ? <Pend>{fb.commanded ? 'STARTING…' : 'STOPPING…'}</Pend> : <b style={{ color: run ? 'var(--good)' : '#FF8A57', fontWeight: 700 }}>{run ? 'ON' : 'OFF'}</b>}</KV></div>
      <KV label="Pump command"><span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 }}>{tripped ? 'Blocked' : fb.commanded ? 'On' : 'Off'}<Toggle checked={fb.commanded && !tripped} pending={fb.pending} disabled={tripped} onChange={fb.send} label="Pump command" /></span></KV>
      <ScheduleLink enabled={sch} onChange={setSch} blocked={tripped} />
    </Card>
  );
}
export function ValveCard({ valve }: { valve: ValveState }) {
  const fb = useSimulatedFeedback(valve.open); const [sch, setSch] = useState(valve.scheduleEnabled);
  const open = fb.confirmed;
  return (
    <Card title="GARDEN VALVE" right={fb.pending ? <Chip tone="warn">{fb.commanded ? 'Opening…' : 'Closing…'}</Chip> : <Chip tone={open ? 'good' : 'warn'}>{open ? 'Open' : 'Closed'}</Chip>}>
      <div style={{ display: 'flex', gap: 22 }}>
        <Eq src="/equipment/garden-valve.svg" alt="Garden valve" w={190} h={114} apply={valveArt(open)} k={String(open)} />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}><div className="kk">VALVE STATUS</div><div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{fb.pending ? <Pend>{fb.commanded ? 'Opening…' : 'Closing…'}</Pend> : open ? 'Open' : 'Closed'}</div></div>
      </div>
      <div style={{ marginTop: 16 }}><KV label="Valve command"><span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 }}>{fb.commanded ? 'Open' : 'Closed'}<Toggle checked={fb.commanded} pending={fb.pending} onChange={fb.send} label="Valve command" /></span></KV></div>
      <ScheduleLink enabled={sch} onChange={setSch} />
    </Card>
  );
}
export const SumpCard = ({ label, ok }: { label: string; ok: boolean }) => (
  <Card title="WATER SUMP" right={<Chip tone={ok ? 'good' : 'bad'}>{label}</Chip>}>
    <div style={{ display: 'flex', gap: 22, flex: 1, minHeight: 0 }}>
      <Eq src="/equipment/water-sump.svg" alt="Water sump" w={210} h="100%" />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6 }}><div className="kk">WATER LEVEL</div><div style={{ fontSize: 30, fontWeight: 700 }}>{label}</div></div>
    </div>
  </Card>
);
export function WaterMeterCard({ meter }: { meter: WaterMeterState }) {
  const cell = (k: string, v: string) => <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}><div className="kk">{k}</div><div className="big" style={{ marginTop: 6 }}>{v}<i>L</i></div></div>;
  return (
    <Card title="WATER METER · MAIN" style={{ gridColumn: 'span 2' }}>
      <div style={{ display: 'flex', gap: 28, flex: 1, minHeight: 0 }}>
        <Eq src="/equipment/water-meter.svg" alt="Water meter" w={290} h="100%" apply={meterArt(meter.cumulativeL)} k={meter.cumulativeL} />
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: '0 32px' }}>
          {cell('CUMULATIVE', meter.cumulativeL)}{cell('THIS MONTH', meter.monthL)}{cell('THIS DAY', meter.todayL)}{cell('YESTERDAY', meter.yesterdayL)}
        </div>
      </div>
    </Card>
  );
}
