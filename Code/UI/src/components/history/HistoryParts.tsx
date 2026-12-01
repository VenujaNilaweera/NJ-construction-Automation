'use client';
import { useState } from 'react';
import type { HistorySource } from '@/lib/types';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ActionButton, Card, IconButton, RouteTabs, Segmented, StatTile } from '@/components/ui/primitives';
import { EChart } from '@/components/charts/EChart';
import { hourlyTrend } from '@/components/charts/options';
import { hourlyCeb } from '@/lib/mock';

export const HistoryTabs = ({ active }: { active: '/history/' | '/history/daily/' }) => (
  <div className="tabrow"><RouteTabs active={active} items={[{ label: 'Trends', href: '/history/', icon: 'hist' }, { label: 'Daily consumption', href: '/history/daily/', icon: 'bars' }]} /></div>
);
export function SourceList({ sources, selected, onSelect }: { sources: HistorySource[]; selected: string; onSelect: (id: string) => void }) {
  const groups = Array.from(new Set(sources.map(s => s.group)));
  return (
    <Card style={{ padding: '18px 16px', overflow: 'hidden' }}>
      {groups.map(g => <div key={g}><div className="hg">{g}</div>{sources.filter(s => s.group === g).map(s => (
        <button key={s.id} className={`hit ${s.id === selected ? 'hsel' : ''}`} onClick={() => onSelect(s.id)}><span className="hic"><Icon name={s.icon as IconName} size={22} /></span><span className="hn">{s.name}</span><span className="hv">{s.latest}</span></button>))}</div>)}
    </Card>
  );
}
export function TrendPanel({ title }: { title: string }) {
  const [metric, setMetric] = useState<'Consumption' | 'Voltage' | 'Current'>('Consumption'); const [range, setRange] = useState<'Today' | '7 days' | '30 days'>('Today');
  const total = hourlyCeb.reduce((a, b) => a + b, 0); const peak = Math.max(...hourlyCeb);
  return (
    <Card style={{ gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div><div className="an" style={{ fontSize: 24 }}>{title} · {metric}</div><div className="as" style={{ fontSize: 15 }}>Hourly energy · {range}, Tue 1 Dec</div></div>
        <div style={{ marginLeft: 'auto' }}><ActionButton icon="dl">Export CSV</ActionButton></div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <Segmented items={['Consumption', 'Voltage', 'Current'] as const} value={metric} onChange={setMetric} /><span style={{ flex: 1 }} />
        <Segmented items={['Today', '7 days', '30 days'] as const} value={range} onChange={setRange} />
        <ActionButton icon="cal">Custom range</ActionButton>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14 }}>
        <StatTile label="TODAY SO FAR" value={total.toFixed(1)} unit="kWh" sub="00:00 – 11:53" /><StatTile label="PEAK HOUR" value={peak.toFixed(1)} unit="kWh" sub="09:00 – 10:00" />
        <StatTile label="AVERAGE" value={(total / hourlyCeb.length).toFixed(1)} unit="kWh/h" sub="per hour" /><StatTile label="VS YESTERDAY" value="+4.2" unit="%" sub="same time of day" />
      </div>
      <div className="chartbox"><EChart label="Hourly consumption today" build={hourlyTrend(hourlyCeb)} /></div>
    </Card>
  );
}
