import { Screen } from '@/components/shell/Screen';
import { LiveWater } from '@/components/water/LiveWater';

export default function WaterPage() {
  return (
    <Screen page="Water" title="Water" subtitle="Tanks, pump, valve and meter" icon="drop" tone="water" report={{ href: '/history/#wmeter' }}>
      <LiveWater />
    </Screen>
  );
}
