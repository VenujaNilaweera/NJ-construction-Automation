'use client';
import { MenuCard } from '@/components/shell/MenuCard';
import { useAlarms } from '@/lib/alarmStore';
import { paths } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';
import { useDataState } from '@/components/shell/DataPill';
import { AlarmList, AlarmLogCard, NoTemperatureCard } from './AlarmComponents';

/** No sensor yet, so it is never shown as "Normal". */
const UNWIRED = ['temp'];

/** Alarms page body: live alarm state on the left, the stored alarm log on the right. */
export function AlarmsView() {
  const { items } = useAlarms();
  const log = usePoll(paths.alarmLog).data;
  const offline = useDataState() === 'offline';
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 520px', gap: 20, flex: 1, minHeight: 0 }}>
      <AlarmList items={items} unwired={UNWIRED} offline={offline} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0, minHeight: 0 }}>
        <NoTemperatureCard />
        <AlarmLogCard entries={log ?? []} />
      </div>
    </div>
  );
}

/** "2 active" / "All normal" chip for the main-menu Alarms card. Without live data nothing is called normal. */
/** The Alarms tile of the main menu: red, with a red outline, while at least one alarm is on. */
export function AlarmMenuCard() {
  const { items } = useAlarms();
  return <MenuCard icon="alarm" tone="alarm" title="Alarms" desc="Active alarms and alarm logs" href="/alarms/" badge={<ActiveAlarmChip />} alert={items.some(i => i.active)} />;
}

export function ActiveAlarmChip() {
  const { items } = useAlarms(); const n = items.filter(i => i.active).length; const offline = useDataState() === 'offline';
  return n > 0 ? <span className="chip warn" style={{ marginRight: 4 }}>{n} active</span> : offline ? <span className="chip warn" style={{ marginRight: 4 }}>No live data</span> : <span className="chip good" style={{ marginRight: 4 }}>All normal</span>;
}
