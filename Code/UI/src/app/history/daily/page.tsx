import { Screen } from '@/components/shell/Screen';
import { DailyConsumption } from '@/components/history/DailyConsumption';

export default function DailyPage() {
  return (
    <Screen page="History" title="History" subtitle="Charts for each device, and how much electricity the building uses" icon="hist" tone="hist" plain>
      <DailyConsumption />
    </Screen>
  );
}
