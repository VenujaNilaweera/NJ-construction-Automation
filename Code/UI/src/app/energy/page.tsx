import { Screen } from '@/components/shell/Screen';
import { LiveMeters } from '@/components/energy/LiveMeters';
import { LivePeriods } from '@/components/energy/LivePeriods';

export default function EnergyPage() {
  return (
    <Screen page="Energy" title="Energy" subtitle="Electrical meters and consumption" icon="zap" tone="energy" report={{ href: '/history/daily/' }}>
      <div className="lbl">METERS</div>
      <LiveMeters />
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, margin: '26px 0 14px' }}>
        <div className="lbl" style={{ margin: 0 }}>CONSUMPTION</div>
        <div style={{ fontSize: 13, color: 'var(--mut)' }}>% is each source&apos;s share of total supply (CEB + GEN). Solar can exceed 100%.</div>
      </div>
      <LivePeriods />
    </Screen>
  );
}
