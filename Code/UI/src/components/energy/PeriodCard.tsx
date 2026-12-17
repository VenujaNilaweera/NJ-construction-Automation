import type { PeriodSummary } from '@/lib/types';
import { kindColor } from './kindColor';
/** Consumption summary for one period (Today / Yesterday / This month) with share-of-supply bars. */
export function PeriodCard({ p }: { p: PeriodSummary }) {
  return (
    <div className="pc">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}><span style={{ fontSize: 20, fontWeight: 700 }}>{p.title}</span><span style={{ fontSize: 13, color: 'var(--mut)' }}>{p.note}</span></div>
      {p.rows.map(r => (
        <div className="prow" key={r.name}>
          <span style={{ color: 'var(--mut2)', fontWeight: 500 }}>{r.name}</span>
          <span style={{ height: 8, borderRadius: 4, background: 'var(--line)', display: 'block' }}><span style={{ display: 'block', height: 8, borderRadius: 4, background: kindColor[r.kind], width: `${Math.min(parseFloat(r.pct) || 0, 100)}%` }} /></span>
          <span style={{ textAlign: 'right', fontWeight: 600, color: 'var(--txt)' }}>{r.kwh} kWh</span><span style={{ textAlign: 'right' }}>{r.pct} %</span>
        </div>
      ))}
      <div className="prow" style={{ borderTop: '1px solid var(--line)', marginTop: 4, height: 46 }}><span style={{ fontWeight: 700, color: 'var(--txt)' }}>TOTAL</span><span /><span style={{ textAlign: 'right', fontWeight: 700, color: 'var(--rail-sec)' }}>{p.total} kWh</span><span /></div>
    </div>
  );
}
