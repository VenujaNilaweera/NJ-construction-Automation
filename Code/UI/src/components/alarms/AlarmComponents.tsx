'use client';
import { useState } from 'react';
import type { AlarmItem, AlarmKind, AlarmLogEntry } from '@/lib/types';
import { downloadReport } from '@/lib/api/client';
import { ActionButton, Card, Chip } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { drawing, useEquipmentStyle } from '@/lib/equipmentStyle';

const iconFile: Record<AlarmKind, string> = { sump: 'water-sump-low-level', tank: 'overhead-tank-low-level', pump: 'water-pump-trip', solar: 'solar-failure', temp: 'server-temperature' };
const A = ({ file, size, className }: { file: string; size: number; className?: string }) => { const [style] = useEquipmentStyle(); return <img className={className} src={drawing(`/alarms/${file}.svg`, style)} alt="" width={size} height={size} style={{ display: 'block', objectFit: 'contain' }} />; };

const clearHint: Partial<Record<AlarmKind, string>> = { pump: 'Reset the trip switch at the motor. Clears by itself when the motor runs again.', solar: 'Clears by itself when the solar meter reads again.', temp: 'Clears by itself when the temperature is back to normal.', sump: 'Clears by itself when the level is back to normal.', tank: 'Clears by itself when the level is back to normal.' };
/** Alarm status list. Every alarm clears by itself when the equipment feed says it is back to normal. */
export function AlarmList({ items, unwired = [], offline }: { items: AlarmItem[]; /** alarms with no signal yet: never shown as "Normal" */ unwired?: string[]; /** no live data: nothing is shown as "Normal" */ offline?: boolean }) {
  const active = items.filter(i => i.active).length;
  const unknown = (i: AlarmItem) => unwired.includes(i.id) || (!!offline && !i.active);
  return (
    <Card title="ALARM STATUS" right={<span style={{ display: 'flex', gap: 8 }}><Chip tone={active ? 'bad' : 'info'}>{active} active</Chip>{offline ? <Chip tone="warn">No live data</Chip> : <Chip tone="info">{items.length - active - unwired.length} normal</Chip>}{unwired.length > 0 && <Chip tone="warn">{unwired.length} not connected</Chip>}</span>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {items.map(i => (
          <div key={i.id} id={`alarm-${i.id}`} className={`arow ${i.active ? 'abad' : ''}`} style={{ flexShrink: 0 }}>
            <div className="atile"><A file={iconFile[i.kind]} size={100} /></div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="an">{i.name}</div><div className="as">{i.source}</div>
              {i.active && <div className="as alarm-hint">{clearHint[i.kind] ?? 'Clears by itself when it is back to normal.'}</div>}
            </div>
            <A file={unknown(i) ? 'status-unknown' : i.active ? 'status-alarm' : 'status-normal'} size={52} className={i.active ? 'alarm-pulse' : undefined} />
            {unknown(i) ? <Chip tone="warn">{unwired.includes(i.id) ? 'Not connected' : 'No live data'}</Chip> : <Chip fixed tone={i.active ? 'bad' : 'info'}>{i.active ? 'Alarm' : 'Normal'}</Chip>}
          </div>
        ))}
      </div>
    </Card>
  );
}
export function NoTemperatureCard() {
  return (
    <Card title="SERVER ROOM TEMPERATURE" right={<Chip tone="warn">Not connected</Chip>}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}><A file="server-temperature" size={72} /><div className="as" style={{ margin: 0 }}>The temperature sensor is not wired to the PLC yet.</div></div>
    </Card>
  );
}
export function AlarmLogCard({ entries }: { entries: AlarmLogEntry[] }) {
  const [problem, setProblem] = useState<string>();
  return (
    <Card title={<span style={{ display: 'flex', alignItems: 'center', gap: 12 }}><A file="alarm-log" size={36} />ALARM LOG HISTORY</span>} style={{ flex: 1, minHeight: 0 }}>
      <div className="scroll-list" style={{ flex: 1, minHeight: 0, marginBottom: 14 }}>
        {entries.length === 0 && <div className="as">No alarms recorded yet.</div>}
        {entries.map(e => <div key={e.id} className="line" style={{ padding: '10px 0' }}><span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}><span className="an" style={{ fontSize: 16 }}>{e.name}</span><span className="as">{e.when}</span></span><Chip fixed tone={e.state === 'Alarm' ? 'bad' : 'info'}>{e.state}</Chip></div>)}
      </div>
      {problem && <div className="as" role="status" style={{ marginBottom: 8 }}>{problem}</div>}
      <ActionButton trailing={<Icon name="dl" />} onClick={() => { setProblem(undefined); downloadReport('alarms', 'month').catch((e: Error) => setProblem(e.message)); }}><A file="alarm-log" size={30} />Alarm Logs · Excel</ActionButton>
    </Card>
  );
}
