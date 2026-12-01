import { Screen } from '@/components/shell/Screen';
import { PumpCard, SumpCard, TankCard, ValveCard, WaterMeterCard } from '@/components/water/WaterCards';
import { water } from '@/lib/mock';

export default function WaterPage() {
  return (
    <Screen page="Water" title="Water" subtitle="Tanks, pump, valve and meter" icon="drop" tone="water" report={{ href: '/history/' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gridTemplateRows: '1fr 1fr', gap: 20, flex: 1, minHeight: 0 }}>
        <TankCard tank={water.tank} /><PumpCard pump={water.pump} /><ValveCard valve={water.valve} />
        <SumpCard label={water.sump.label} ok={water.sump.ok} /><WaterMeterCard meter={water.meter} />
      </div>
    </Screen>
  );
}
