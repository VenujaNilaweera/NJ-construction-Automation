import { Screen } from '@/components/shell/Screen';
import { MeterCard } from '@/components/energy/MeterCard';
import { PeriodCard } from '@/components/energy/PeriodCard';
import { meters, periods } from '@/lib/mock';

export default function EnergyPage() {
  return (
    <Screen page="Energy" title="Energy" subtitle="Electrical meters and consumption" icon="zap" tone="energy" report={{ href: '/history/daily/' }}>
      <div className="lbl">METERS</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,minmax(0,1fr))', gap: 20 }}>{meters.map(m => <MeterCard key={m.id} m={m} />)}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, margin: '26px 0 14px' }}>
        <div className="lbl" style={{ margin: 0 }}>CONSUMPTION</div>
        <div style={{ fontSize: 13, color: 'var(--mut)' }}>% is each source&apos;s share of total supply (CEB + GEN). Solar can exceed 100%.</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 20 }}>{periods.map(p => <PeriodCard key={p.title} p={p} />)}</div>
    </Screen>
  );
}
