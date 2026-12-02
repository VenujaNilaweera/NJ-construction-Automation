import { Screen } from '@/components/shell/Screen';
import { AlarmsView } from '@/components/alarms/AlarmsView';
import { temperature } from '@/lib/mock';

export default function AlarmsPage() {
  return (
    <Screen page="Alarms" title="Alarms" subtitle="Active alarms and alarm logs" icon="alarm" tone="alarm">
      <AlarmsView temperature={temperature} />
    </Screen>
  );
}
