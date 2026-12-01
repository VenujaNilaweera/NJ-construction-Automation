import { Screen } from '@/components/shell/Screen';
import { AlarmList, AlarmLogCard, TemperatureCard } from '@/components/alarms/AlarmComponents';
import { alarmLog, alarms, temperature } from '@/lib/mock';

export default function AlarmsPage() {
  return (
    <Screen page="Alarms" title="Alarms" subtitle="Active alarms and alarm logs" icon="alarm" tone="alarm">
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 520px', gap: 20, flex: 1, minHeight: 0 }}>
        <AlarmList items={alarms} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0, minHeight: 0 }}><TemperatureCard t={temperature} /><AlarmLogCard entries={alarmLog} /></div>
      </div>
    </Screen>
  );
}
