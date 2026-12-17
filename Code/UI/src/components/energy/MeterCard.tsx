'use client';
import Link from 'next/link';
import { useAlarms } from '@/lib/alarmStore';
import type { MeterKind, MeterReading } from '@/lib/types';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useDataState } from '@/components/shell/DataPill';
const kindStyle: Record<MeterKind, { icon: IconName; color: string }> = {
  ceb: { icon: 'zap', color: '#A6CE39' }, generator: { icon: 'pump', color: '#F5A04A' }, ac: { icon: 'wind', color: '#6FB0FF' },
  solar: { icon: 'sun', color: '#F5B94A' }, car: { icon: 'car', color: '#9B7BE0' },
};

/** One electrical meter (CEB, generator, AC, solar) — same component, different data. */
export function MeterCard({ m }: { m: MeterReading }) {
  // Solar follows the shared alarm state: a failure tints the card red until the inverter voltage returns (the feed clears it).
  const { items } = useAlarms(); const fault = m.kind === 'solar' && !!items.find(i => i.id === 'solar')?.active;
  const old = useDataState() === 'offline'; // last known values must not look live
  const lost = !old && !!m.lost; // the PLC cannot reach this meter
  const active = !old && parseFloat(m.a) > 0; const sc = fault || lost ? '#E5484D' : active ? '#A6CE39' : '#7889A6'; const k = kindStyle[m.kind];
  const Item = ({ l, v, u }: { l: string; v: string; u: string }) => <div><div className="k">{l}</div><div className="v">{v}<i>{u}</i></div></div>;
  return (
    <div className={`mc ${fault || lost ? 'tripped' : ''}`} style={{ height: 410 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--tile)', border: '1px solid var(--tile-bd)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: k.color }}><Icon name={k.icon} size={24} /></div>
        <div style={{ fontSize: 18, fontWeight: 600, flex: 1 }}>{m.name}</div>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: sc }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: sc }} />{lost ? 'No signal' : fault ? 'Fault' : m.v === '—' ? 'No data' : old ? 'Not live' : active ? 'Active' : 'Idle'}</span>
      </div>
      <div style={{ marginTop: 16 }}>{lost ? <div className="k" style={{ color: 'var(--bad)' }}>NO MODBUS DATA</div> : fault ? <Link href="/alarms/#alarm-solar" className="k" style={{ color: 'var(--bad)', textDecoration: 'none' }}>FAULT · VIEW ALARM →</Link> : <div className="k">ACTIVE POWER</div>}<div style={{ fontSize: 42, fontWeight: 700, letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1, marginTop: 4 }}>{m.kw}<span style={{ fontSize: 18, color: 'var(--mut2)', fontWeight: 500, marginLeft: 6 }}>kW</span></div></div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 12px', marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
        <Item l="VOLTAGE" v={m.v} u="V" /><Item l="CURRENT" v={m.a} u="A" /><Item l="FREQUENCY" v={m.hz} u="Hz" /><Item l="POWER FACTOR" v={m.pf} u="" /><Item l="APPARENT" v={m.kva} u="kVA" />
      </div>
      <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span className="k">TODAY</span><span style={{ fontSize: 17, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{m.kwh} <span style={{ fontSize: 13, color: 'var(--mut2)', fontWeight: 500 }}>kWh</span></span>
      </div>
    </div>
  );
}
