'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useSmooth } from '@/lib/useSmooth';
import { paths, timerApi } from '@/lib/api/client';
import { refresh, setPolled } from '@/lib/api/usePoll';
import { useEquipmentFeedback } from '@/lib/useFeedback';
import { useAlarms } from '@/lib/alarmStore';
import type { TimerDevice, PumpState, TankState, ValveState, WaterMeterState } from '@/lib/types';
import { Card, Chip, KV, Toggle, ActionButton } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { EquipmentArt } from '@/components/ui/EquipmentArt';
import { useMayControl } from '@/components/login/useRights';
import { LastCommandNote } from '@/components/login/LastCommandNote';

const Eq = ({ src, alt, w, h, apply, k = '' }: { src: string; alt: string; w: number | string; h: number | string; apply?: (s: SVGSVGElement) => void; k?: string }) =>
  <div className="slot" style={{ width: w, height: h }}><EquipmentArt src={src} label={alt} apply={apply} applyKey={k} /></div>;

/* Drive the drawings' tagged parts. CONFIRMED feedback only: the toggles are commands and never move these. */
const part = (s: SVGSVGElement, n: string) => s.querySelector<SVGElement>(`[data-part="${n}"]`);
/** Water in a drawing (SVG units): y of the bottom, height when full, and the y the file is drawn at. */
interface WaterArt { bottom: number; full: number; drawnY: number }
const TANK_ART: WaterArt = { bottom: 239, full: 177.3, drawnY: 91.26 };
const SUMP_ART: WaterArt = { bottom: 208, full: 110, drawnY: 120.25 };
/** Water rises and falls with the fill level (0 to 1); its surface moves gently while there is water. */
const waterLevel = ({ bottom, full, drawnY }: WaterArt, fill: number) => (s: SVGSVGElement) => {
  const y = bottom - full * Math.min(1, Math.max(0, fill)); const w = part(s, 'water'); const f = part(s, 'surface');
  if (w) { w.style.y = `${y}px`; w.style.height = `${bottom - y}px`; }
  if (f) { f.style.transform = `translateY(${y - drawnY}px)`; f.classList.toggle('eq-wave', fill > 0); }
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
/** The dial shows today's litres (whole litres), the same as TODAY beside it. */
const meterArt = (todayL: string) => (s: SVGSVGElement) => {
  const t = part(s, 'total'); const litres = Math.floor(parseFloat(todayL.replace(/,/g, '')));
  if (!t || !Number.isFinite(litres)) return;
  const text = String(litres);
  t.textContent = text;
  t.setAttribute('font-size', String(text.length <= 5 ? 15 : Math.max(7, Math.floor((15 * 5) / text.length)))); // long totals shrink to stay inside the display
};

export function TankCard({ tank }: { tank: TankState }) {
  const level = tank.levelM ?? 0; const pct = Math.round((level / tank.capacityM) * 100);
  const shown = useSmooth(tank.levelM); // the figure counts up or down while the water moves
  return (
    <Card title="OVERHEAD WATER TANK" right={<Chip tone={tank.levelM === null ? 'info' : tank.label === 'Low level' ? 'bad' : 'good'}>{tank.label}</Chip>}>
      <div style={{ display: 'flex', gap: 18, flex: 1, minHeight: 0, alignItems: 'center' }}>
        <Eq src="/equipment/overhead-tank.svg" alt="Overhead tank" w={162} h={228} apply={waterLevel(TANK_ART, level / tank.capacityM)} k={String(pct)} />
        <div style={{ display: 'flex', gap: 8, height: 228, flex: 'none' }}>
          <div style={{ width: 30, height: '100%', borderRadius: 15, background: 'var(--line)', position: 'relative', overflow: 'hidden' }}><div className="level-fill" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${pct}%`, borderRadius: 15, background: '#4F9BFF' }} /></div>
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: 12, color: 'var(--mut)', fontWeight: 600, padding: '2px 0' }}><span>{tank.capacityM} m</span><span>0 m</span></div>
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6 }}>
          <div className="kk">WATER LEVEL</div><div className="big">{shown === null ? '—' : shown.toFixed(2)}<i>m</i></div><div style={{ fontSize: 15, color: 'var(--mut2)' }}>of {tank.capacityM} m capacity</div>
        </div>
      </div>
    </Card>
  );
}
/** Timer row of a card: opens Schedule > Water timers, and the switch turns the automatic timers on or off. */
function ScheduleLink({ device, auto: saved, count, next }: { device: TimerDevice; auto: boolean; count: number; next?: string | null }) {
  const hasTimes = count > 0;
  const auto = saved && hasTimes; // nothing set: it shows Off and cannot be switched until a time is added
  const may = useMayControl(device);
  const [busy, setBusy] = useState(false);
  const flip = (on: boolean) => {
    setBusy(true);
    timerApi.setAuto(device, on).then(() => timerApi.load().then(d => setPolled(paths.waterTimers, d)), () => undefined)
      .finally(() => { void refresh(paths.water); setBusy(false); });
  };
  return (
    <div className="sbtn sbtn-sched">
      <Link className="sched-go" href="/schedule/#water"><Icon name="cal" size={18} />
        <span style={{ flex: 1 }}>{auto ? 'Automation · Auto' : 'Automation · Off'}</span>
        <span className="sched-next">{!auto ? 'not running' : hasTimes ? (next ?? 'nothing planned') : 'no times set'}</span>
      </Link>
      <Toggle checked={auto} pending={busy} disabled={!may || !hasTimes} onChange={flip} label={`${device === 'pump' ? 'Pump' : 'Valve'} timer automatic`} />
    </div>
  );
}
const Pend = ({ children }: { children: React.ReactNode }) => <b style={{ color: 'var(--lx-pend)', fontWeight: 700 }}>{children}</b>;
/** The state comes from the backend; the toggle posts the command. */
export function PumpCard({ pump, onCommand }: { pump: PumpState; onCommand: (on: boolean) => void }) {
  // Confirmed state (feedback) drives the chip and status; the toggle is only the command.
  const may = useMayControl('pump');
  const fb = useEquipmentFeedback(pump.running, pump.commandOn, onCommand); 
  const run = fb.confirmed; const { items } = useAlarms();
  const tripped = items.find(i => i.id === 'pump')?.active ?? pump.tripAlarm; // shared alarm state: follows the motor contactor input, clears by itself
  // Trip = the pump was switched on but the motor gave no feedback. The command stays on, so the motor runs again when the trip switch is reset. The operator can still switch it off.
  const commandHeld = tripped && !!fb.commanded;
  // INTERLOCK: while tripped, the command switch cannot start the pump (see commandHeld above).
  return (
    <Card title="WATER PUMP" className={tripped ? 'tripped' : ''} right={tripped ? <Chip tone="bad">Tripped</Chip> : fb.noFeedback ? <Chip tone="bad">No feedback</Chip> : fb.pending ? <Chip tone="warn">{fb.commanded ? 'Starting…' : 'Stopping…'}</Chip> : <Chip tone={run ? 'good' : 'warn'}>{run ? 'Running' : 'Off'}</Chip>}>
      <div style={{ display: 'flex', gap: 22 }}>
        <Eq src="/equipment/water-pump.svg" alt="Water pump" w={190} h={114} apply={pumpArt(run, tripped, fb.pending)} k={`${run}|${tripped}|${fb.pending}`} />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}><div className="kk">PUMP TRIP ALARM</div><div style={{ marginTop: 8 }}><Chip tone={tripped ? 'bad' : 'info'}>{tripped ? 'Tripped' : 'Normal'}</Chip></div></div>
      </div>
      {tripped && <div className="trip-note" role="alert"><Icon name="alarm" size={18} /><span><b>Pump tripped.</b> {commandHeld ? 'Reset the trip switch at the motor. The pump then starts by itself, because the command is still on.' : 'It cannot be started while the motor contactor reports a trip.'} <Link href="/alarms/#alarm-pump" style={{ color: 'inherit', fontWeight: 700 }}>View alarm →</Link></span></div>}
      <div style={{ marginTop: tripped ? 10 : 16 }}><KV label="On/Off status">{fb.pending ? <Pend>{fb.commanded ? 'STARTING…' : 'STOPPING…'}</Pend> : <b style={{ color: run ? 'var(--good)' : '#FF8A57', fontWeight: 700 }}>{run ? 'ON' : 'OFF'}</b>}</KV></div>
      <KV label="Pump command"><span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 }}>{commandHeld ? 'On' : tripped ? 'Blocked' : fb.commanded === null ? '—' : fb.commanded ? 'On' : 'Off'}<Toggle checked={!!fb.commanded && (!tripped || commandHeld)} pending={fb.pending && !commandHeld} disabled={!may || (tripped && !commandHeld) || fb.commanded === null} onChange={fb.send} label="Pump command" /></span></KV>
      <LastCommandNote id="pump" />
      <ScheduleLink device="pump" auto={pump.scheduleAuto ?? true} count={pump.scheduleCount ?? 0} next={pump.scheduleNext} />
    </Card>
  );
}
export function ValveCard({ valve, onCommand }: { valve: ValveState; onCommand: (open: boolean) => void }) {
  const may = useMayControl('valve');
  const fb = useEquipmentFeedback(valve.open, valve.commandOpen, onCommand); 
  const open = fb.confirmed;
  return (
    <Card title="GARDEN VALVE" right={fb.noFeedback ? <Chip tone="bad">No feedback</Chip> : fb.pending ? <Chip tone="warn">{fb.commanded ? 'Opening…' : 'Closing…'}</Chip> : <Chip tone={open ? 'good' : 'warn'}>{open ? 'Open' : 'Closed'}</Chip>}>
      <div style={{ display: 'flex', gap: 22 }}>
        <Eq src="/equipment/garden-valve.svg" alt="Garden valve" w={190} h={114} apply={valveArt(open)} k={String(open)} />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}><div className="kk">VALVE STATUS</div><div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{fb.pending ? <Pend>{fb.commanded ? 'Opening…' : 'Closing…'}</Pend> : open ? 'Open' : 'Closed'}</div></div>
      </div>
      <div style={{ marginTop: 16 }}><KV label="Valve command"><span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 }}>{fb.commanded === null ? '—' : fb.commanded ? 'Open' : 'Closed'}<Toggle checked={!!fb.commanded} pending={fb.pending} disabled={!may || fb.commanded === null} onChange={fb.send} label="Valve command" /></span></KV></div>
      <LastCommandNote id="valve" on="Opened" off="Closed" />
      <ScheduleLink device="valve" auto={valve.scheduleAuto ?? true} count={valve.scheduleCount ?? 0} next={valve.scheduleNext} />
    </Card>
  );
}
export const SumpCard = ({ label, ok, fill }: { label: string; ok: boolean | null; fill: number | null }) => (
  <Card title="WATER SUMP" right={<Chip tone={ok === null ? 'info' : ok ? 'good' : 'bad'}>{label}</Chip>}>
    <div style={{ display: 'flex', gap: 22, flex: 1, minHeight: 0 }}>
      <Eq src="/equipment/water-sump.svg" alt="Water sump" w={210} h="100%" apply={waterLevel(SUMP_ART, fill ?? 0)} k={String(fill)} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6 }}><div className="kk">WATER LEVEL</div><div style={{ fontSize: 30, fontWeight: 700 }}>{label}</div></div>
    </div>
  </Card>
);
export function WaterMeterCard({ meter }: { meter: WaterMeterState }) {
  const cell = (k: string, v: string, note?: string) => <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}><div className="kk">{k}{note && <span className="kk-note">{note}</span>}</div><div className="big" style={{ marginTop: 6 }}>{v}<i>L</i></div></div>;
  return (
    <Card title="WATER METER · MAIN" style={{ gridColumn: 'span 2' }}>
      <div style={{ display: 'flex', gap: 28, flex: 1, minHeight: 0 }}>
        <Eq src="/equipment/water-meter.svg" alt="Water meter" w={290} h="100%" apply={meterArt(meter.todayL)} k={meter.todayL} />
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: '0 32px' }}>
          {cell('TODAY', meter.todayL, 'PLC counter')}{cell('THIS MONTH', meter.monthL)}{cell('YESTERDAY', meter.yesterdayL)}{cell('CUMULATIVE', meter.cumulativeL, 'since installation')}
        </div>
      </div>
    </Card>
  );
}
