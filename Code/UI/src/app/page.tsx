import { AppShell } from '@/components/shell/AppShell';
import { MenuCard } from '@/components/shell/MenuCard';
import { ConnectivityStrip } from '@/components/shell/ConnectivityStrip';
import { connectivity } from '@/lib/mock';
import { ActiveAlarmChip } from '@/components/alarms/AlarmsView';

export default function MainMenu() {
  return (
    <AppShell>
      <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', background: '#fff', overflow: 'hidden', borderRadius: '28px 0 0 28px' }}>
        <div className="hero">
          <img className="hero-img" src="/images/building-hero.jpg" alt="" loading="eager" decoding="sync" fetchPriority="high" />
          <div className="hero-ovl" />
          <div style={{ maxWidth: 760 }}>
            <div className="hero-eyebrow">NJ CONSULTANTS &nbsp;/&nbsp; LOCAL OPERATIONS</div>
            <h1 className="hero-title">Building management system</h1>
          </div>
          <div className="menu-cols">
            <section className="menu-col"><div className="menu-lbl">BUILDING SYSTEMS</div>
              <div className="menu-stack">
                <MenuCard icon="zap" tone="energy" title="Energy" desc="Electrical meters and consumption" href="/energy/" />
                <MenuCard icon="drop" tone="water" title="Water" desc="Tanks, pump, valve and meter" href="/water/" />
                <MenuCard icon="bulb" tone="light" title="Lights & Shades" desc="Lighting and shade systems" href="/lights/" />
              </div></section>
            <section className="menu-col"><div className="menu-lbl">EVENTS &amp; RECORDS</div>
              <div className="menu-stack">
                <MenuCard icon="alarm" tone="alarm" title="Alarms" desc="Active alarms and alarm logs" href="/alarms/" badge={<ActiveAlarmChip />} />
                <MenuCard icon="calcheck" tone="sched" title="Schedule" desc="Building maintenance calendar" href="/schedule/" />
                <MenuCard icon="trend" tone="hist" title="History" desc="Historical data and trend graphs" href="/history/" />
              </div></section>
          </div>
        </div>
        <div className="about"><ConnectivityStrip data={connectivity} /><div style={{ display: 'flex', alignItems: 'center', gap: 40 }}><span style={{ fontSize: 15, color: '#b0b0b0' }}>DIMO &nbsp;•&nbsp; On-premises building management &nbsp;•&nbsp;</span><img src="/branding/dimo-logo.png" alt="DIMO — The perfect partner" style={{ height: 64, width: 'auto', display: 'block' }} /></div></div>
      </main>
    </AppShell>
  );
}
