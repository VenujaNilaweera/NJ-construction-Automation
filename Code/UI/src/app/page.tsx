import { AppShell } from '@/components/shell/AppShell';
import { MenuCard } from '@/components/shell/MenuCard';

export default function MainMenu() {
  return (
    <AppShell>
      <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', background: '#fff', overflow: 'hidden', borderRadius: '28px 0 0 28px' }}>
        <div className="hero">
          <div style={{ width: 760 }}>
            <div style={{ fontSize: 15, letterSpacing: '.14em', color: '#A6CE39', fontWeight: 600 }}>NJ CONSULTANTS &nbsp;/&nbsp; LOCAL OPERATIONS</div>
            <h1 style={{ margin: '10px 0 8px', fontSize: 58, fontWeight: 700, letterSpacing: '-.02em', lineHeight: 1.1, color: '#fff' }}>Building management system</h1>
            <div style={{ fontSize: 20, color: '#DDE2E6' }}>Select a module to continue.</div>
          </div>
          <div style={{ display: 'flex', gap: 28, marginTop: 79 }}>
            <section style={{ width: 700 }}><div className="menu-lbl">BUILDING SYSTEMS</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <MenuCard icon="zap" tone="energy" title="Energy" desc="Electrical meters and consumption" href="/energy/" />
                <MenuCard icon="drop" tone="water" title="Water" desc="Tanks, pump, valve and meter" href="/water/" />
                <MenuCard icon="bulb" tone="light" title="Lights & Shades" desc="Lighting and shade systems" />
              </div></section>
            <section style={{ width: 700 }}><div className="menu-lbl">EVENTS &amp; RECORDS</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <MenuCard icon="alarm" tone="alarm" title="Alarms" desc="Active alarms and alarm logs" href="/alarms/" badge={<span className="chip warn" style={{ marginRight: 4 }}>1 active</span>} />
                <MenuCard icon="calcheck" tone="sched" title="Schedule" desc="Building maintenance calendar" href="/schedule/" />
                <MenuCard icon="trend" tone="hist" title="History" desc="Historical data and trend graphs" href="/history/" />
              </div></section>
          </div>
        </div>
        <div className="about"><span style={{ fontSize: 16, fontWeight: 600, color: '#1A2233' }}>About NJ Automation</span><span style={{ fontSize: 15, color: '#5A6573' }}>DIMO &nbsp;•&nbsp; On-premises building management &nbsp;•&nbsp; Design draft</span></div>
      </main>
    </AppShell>
  );
}
