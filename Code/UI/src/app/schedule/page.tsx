import { Screen } from '@/components/shell/Screen';
import { MaintenanceCalendar } from '@/components/schedule/MaintenanceCalendar';
import { TODAY, maintenance } from '@/lib/mock';

export default function SchedulePage() {
  return (
    <Screen page="Schedule" title="Schedule" subtitle="Building maintenance calendar" icon="calcheck" tone="sched">
      <MaintenanceCalendar events={maintenance} today={TODAY} />
    </Screen>
  );
}
