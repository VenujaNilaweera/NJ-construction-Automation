import Link from 'next/link';
import type { RailGroup } from '@/lib/types';
import { Icon } from '@/components/ui/Icon';
import { SIMULATION } from '@/lib/config';
/** Left "Live status" rail. Presentational: pass groups from a live-data hook. */
export function LiveRail({ groups }: { groups: RailGroup[] }) {
  return (
    <aside className="rail">
      <div>
        <div style={{ fontSize: 28, fontWeight: 700 }}>Live status</div>
        {SIMULATION && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 13, letterSpacing: '.12em', color: '#F7A94B', fontWeight: 600 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#F28C28' }} />SAMPLE READINGS
          </div>
        )}
      </div>
      {groups.map(g => (
        <div key={g.title} style={{ borderTop: '1px solid var(--line2)', paddingTop: 16 }}>
          <div className="sec">{g.title}</div>
          {g.rows.map(r => <div className="rr" key={r.label}><span>{r.label}</span><b>{r.value}</b></div>)}
        </div>
      ))}
      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Link className="rail-set" href="/settings/"><Icon name="settings" size={20} />Settings</Link>
        {SIMULATION && <div style={{ fontSize: 13, color: 'var(--rail-note)' }}>Illustrative values · Not live</div>}
      </div>
    </aside>
  );
}
