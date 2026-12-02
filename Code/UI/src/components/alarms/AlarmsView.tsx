'use client';
import type { TemperatureAlarm } from '@/lib/types';
import { setAlarmActive, useAlarms } from '@/lib/alarmStore';
import { SIMULATION } from '@/lib/config';
import { AlarmList, AlarmLogCard, TemperatureCard } from './AlarmComponents';

/** Alarms page body: the shared alarm state drives the list, the temperature card and the log. */
export function AlarmsView({ temperature }: { temperature: TemperatureAlarm }) {
  const { items, log } = useAlarms();
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 520px', gap: 20, flex: 1, minHeight: 0 }}>
      <AlarmList items={items} onSimulate={SIMULATION ? setAlarmActive : undefined} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0, minHeight: 0 }}>
        <TemperatureCard t={{ ...temperature, active: items.find(i => i.id === 'temp')?.active ?? temperature.active }} />
        <AlarmLogCard entries={log} />
      </div>
    </div>
  );
}

/** "2 active" / "All normal" chip for the main-menu Alarms card. */
export function ActiveAlarmChip() {
  const { items } = useAlarms(); const n = items.filter(i => i.active).length;
  return n > 0 ? <span className="chip warn" style={{ marginRight: 4 }}>{n} active</span> : <span className="chip good" style={{ marginRight: 4 }}>All normal</span>;
}
