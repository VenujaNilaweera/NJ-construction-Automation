'use client';
import { useState } from 'react';
import type { PumpState, TankState, ValveState, WaterMeterState } from '@/lib/types';
import { Card, Chip, KV, Toggle, ActionButton } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';

const Eq = ({ src, alt, w, h }: { src: string; alt: string; w: number | string; h: number | string }) =>
  <div className="slot" style={{ width: w, height: h }}><img src={src} alt={alt} /></div>;

export function TankCard({ tank }: { tank: TankState }) {
  const pct = Math.round((tank.levelM / tank.capacityM) * 100);
  return (
    <Card title="OVERHEAD WATER TANK" right={<Chip tone="good">{tank.label}</Chip>}>
      <div style={{ display: 'flex', gap: 18, flex: 1, minHeight: 0, alignItems: 'center' }}>
        <Eq src="/equipment/overhead-tank.svg" alt="Overhead tank" w={162} h={228} />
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
const ScheduleLink = ({ enabled, onChange }: { enabled: boolean; onChange: (v: boolean) => void }) => (
  <ActionButton icon="cal" href="/schedule/" className="sbtn-sched" trailing={<span style={{ fontSize: 16, color: 'var(--mut2)', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 10 }}>{enabled ? 'Enabled' : 'Disabled'}<Toggle checked={enabled} onChange={onChange} label="Schedule enabled" /></span>}>Schedule</ActionButton>
);
export function PumpCard({ pump }: { pump: PumpState }) {
  const [cmd, setCmd] = useState(pump.commandOn); const [sch, setSch] = useState(pump.scheduleEnabled);
  return (
    <Card title="WATER PUMP" right={<Chip tone={pump.running ? 'good' : 'warn'}>{pump.running ? 'Running' : 'Off'}</Chip>}>
      <div style={{ display: 'flex', gap: 22 }}>
        <Eq src="/equipment/water-pump.svg" alt="Water pump" w={190} h={114} />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}><div className="kk">PUMP TRIP ALARM</div><div style={{ marginTop: 8 }}><Chip tone={pump.tripAlarm ? 'bad' : 'info'}>{pump.tripAlarm ? 'Tripped' : 'Normal'}</Chip></div></div>
      </div>
      <div style={{ marginTop: 16 }}><KV label="On/Off status"><b style={{ color: pump.running ? 'var(--good)' : '#FF8A57', fontWeight: 700 }}>{pump.running ? 'ON' : 'OFF'}</b></KV></div>
      <KV label="Pump command"><span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 }}>{cmd ? 'On' : 'Off'}<Toggle checked={cmd} onChange={setCmd} label="Pump command" /></span></KV>
      <ScheduleLink enabled={sch} onChange={setSch} />
    </Card>
  );
}
export function ValveCard({ valve }: { valve: ValveState }) {
  const [cmd, setCmd] = useState(valve.commandOpen); const [sch, setSch] = useState(valve.scheduleEnabled);
  return (
    <Card title="GARDEN VALVE" right={<Chip tone={valve.open ? 'good' : 'warn'}>{valve.open ? 'Open' : 'Closed'}</Chip>}>
      <div style={{ display: 'flex', gap: 22 }}>
        <Eq src="/equipment/garden-valve.svg" alt="Garden valve" w={190} h={114} />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}><div className="kk">VALVE STATUS</div><div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{valve.open ? 'Open' : 'Closed'}</div></div>
      </div>
      <div style={{ marginTop: 16 }}><KV label="Valve command"><span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16 }}>{cmd ? 'Open' : 'Closed'}<Toggle checked={cmd} onChange={setCmd} label="Valve command" /></span></KV></div>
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
        <Eq src="/equipment/water-meter.svg" alt="Water meter" w={290} h="100%" />
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: '0 32px' }}>
          {cell('CUMULATIVE', meter.cumulativeL)}{cell('THIS MONTH', meter.monthL)}{cell('THIS DAY', meter.todayL)}{cell('YESTERDAY', meter.yesterdayL)}
        </div>
      </div>
    </Card>
  );
}
