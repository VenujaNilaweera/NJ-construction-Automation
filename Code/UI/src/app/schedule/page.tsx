import { Screen } from '@/components/shell/Screen';
import { LiveSchedule } from '@/components/schedule/LiveSchedule';

export default function SchedulePage() {
  return (
    <Screen page="Schedule" title="Schedule" subtitle="Building maintenance calendar" icon="calcheck" tone="sched" plain>
      <LiveSchedule />
    </Screen>
  );
}
