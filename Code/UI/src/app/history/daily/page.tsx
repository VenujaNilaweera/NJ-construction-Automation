import { Screen } from '@/components/shell/Screen';
import { DailyConsumption } from '@/components/history/DailyConsumption';

export default function DailyPage() {
  return (
    <Screen page="History" title="History" subtitle="Trends and readings for every meter and sensor" icon="hist" tone="hist">
      <DailyConsumption />
    </Screen>
  );
}
