import type { MeterKind, MeterReading } from '@/lib/types';
import { Icon, type IconName } from '@/components/ui/Icon';
const kindStyle: Record<MeterKind, { icon: IconName; color: string }> = {
  ceb: { icon: 'zap', color: '#A6CE39' }, generator: { icon: 'pump', color: '#F5A04A' }, ac: { icon: 'wind', color: '#6FB0FF' },
  solar: { icon: 'sun', color: '#F5B94A' }, charger: { icon: 'plug', color: '#4FCB8B' },
};
export const kindColor: Record<MeterKind, string> = { ceb: '#4C86E8', generator: '#F28C28', ac: '#4F9BFF', solar: '#A6CE39', charger: '#3FB878' };

/** One electrical meter (CEB, generator, AC, solar, EV charger) — same component, different data. */
export function MeterCard({ m }: { m: MeterReading }) {
  const active = parseFloat(m.a) > 0; const sc = active ? '#A6CE39' : '#7889A6'; const k = kindStyle[m.kind];
  const Item = ({ l, v, u }: { l: string; v: string; u: string }) => <div><div className="k">{l}</div><div className="v">{v}<i>{u}</i></div></div>;
  return (
    <div className="mc" style={{ height: 396 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--tile)', border: '1px solid var(--tile-bd)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: k.color }}><Icon name={k.icon} size={24} /></div>
        <div style={{ fontSize: 18, fontWeight: 600, flex: 1 }}>{m.name}</div>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: sc }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: sc }} />{active ? 'Active' : 'Idle'}</span>
      </div>
      <div style={{ marginTop: 20 }}><div className="k">ACTIVE POWER</div><div style={{ fontSize: 42, fontWeight: 700, letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1, marginTop: 4 }}>{m.kw}<span style={{ fontSize: 18, color: 'var(--mut2)', fontWeight: 500, marginLeft: 6 }}>kW</span></div></div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px 12px', marginTop: 20, paddingTop: 18, borderTop: '1px solid var(--line)' }}>
        <Item l="VOLTAGE" v={m.v} u="V" /><Item l="CURRENT" v={m.a} u="A" /><Item l="FREQUENCY" v={m.hz} u="Hz" /><Item l="POWER FACTOR" v={m.pf} u="%" /><Item l="APPARENT" v={m.kva} u="kVA" />
      </div>
      <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span className="k">TOTAL</span><span style={{ fontSize: 17, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{m.kwh} <span style={{ fontSize: 13, color: 'var(--mut2)', fontWeight: 500 }}>kWh</span></span>
      </div>
    </div>
  );
}
