'use client';
import { useState } from 'react';
import type { AlarmItem, AlarmKind, AlarmLogEntry, TemperatureAlarm } from '@/lib/types';
import { ActionButton, Card, Chip } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';

const iconFile: Record<AlarmKind, string> = { sump: 'water-sump-low-level', tank: 'overhead-tank-low-level', pump: 'water-pump-trip', solar: 'solar-failure', temp: 'server-temperature' };
const A = ({ file, size }: { file: string; size: number }) => <img src={`/alarms/${file}.svg`} alt="" width={size} height={size} style={{ display: 'block', objectFit: 'contain' }} />;

export function AlarmList({ items }: { items: AlarmItem[] }) {
  const active = items.filter(i => i.active).length;
  return (
    <Card title="ALARM STATUS" right={<span style={{ display: 'flex', gap: 8 }}><Chip tone="bad">{active} active</Chip><Chip tone="info">{items.length - active} normal</Chip></span>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0 }}>
        {items.map(i => (
          <div key={i.id} id={`alarm-${i.id}`} className={`arow ${i.active ? 'abad' : ''}`}>
            <div className="atile"><A file={iconFile[i.kind]} size={100} /></div>
            <div style={{ flex: 1, minWidth: 0 }}><div className="an">{i.name}</div><div className="as">{i.source}</div></div>
            <A file={i.active ? 'status-alarm' : 'status-normal'} size={52} />
            <Chip fixed tone={i.active ? 'bad' : 'info'}>{i.active ? 'Alarm' : 'Normal'}</Chip>
          </div>
        ))}
      </div>
    </Card>
  );
}
function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="line" style={{ padding: '16px 0' }}><span>{label}</span>
      <span className="fld" style={{ minWidth: 150, justifyContent: 'space-between' }}>{value.toFixed(1)} °C
        <span className="stp"><button aria-label={`Increase ${label}`} className="ib sm" style={{ width: 22, height: 18, border: 0, background: 'none' }} onClick={() => onChange(+(value + 0.5).toFixed(1))}><Icon name="up" size={14} /></button>
          <button aria-label={`Decrease ${label}`} className="ib sm" style={{ width: 22, height: 18, border: 0, background: 'none' }} onClick={() => onChange(+(value - 0.5).toFixed(1))}><Icon name="down" size={14} /></button></span></span>
    </div>
  );
}
export function TemperatureCard({ t }: { t: TemperatureAlarm }) {
  const [hi, setHi] = useState(t.highC); const [lo, setLo] = useState(t.lowC);
  return (
    <Card title="SERVER ROOM TEMPERATURE" right={<Chip tone={t.active ? 'warn' : 'info'}>{t.active ? 'Alarm' : 'Normal'}</Chip>}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 10 }}><A file="server-temperature" size={72} /><div><div className="big">{t.readingC.toFixed(1)}<i>°C</i></div><div className="as" style={{ marginTop: 4 }}>current reading</div></div></div>
      <Stepper label="High level setpoint" value={hi} onChange={setHi} /><Stepper label="Low level setpoint" value={lo} onChange={setLo} />
    </Card>
  );
}
export function AlarmLogCard({ entries }: { entries: AlarmLogEntry[] }) {
  return (
    <Card title={<span style={{ display: 'flex', alignItems: 'center', gap: 12 }}><A file="alarm-log" size={36} />ALARM LOG HISTORY</span>} style={{ flex: 1, minHeight: 0 }}>
      <div className="scroll-list" style={{ flex: 1, minHeight: 0, marginBottom: 14 }}>
        {entries.map(e => <div key={e.id} className="line" style={{ padding: '10px 0' }}><span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}><span className="an" style={{ fontSize: 16 }}>{e.name}</span><span className="as">{e.when}</span></span><Chip fixed tone={e.state === 'Alarm' ? 'bad' : 'info'}>{e.state}</Chip></div>)}
      </div>
      <ActionButton href="#" trailing={<Icon name="right" />}><A file="alarm-log" size={30} />Alarm Logs</ActionButton>
    </Card>
  );
}
