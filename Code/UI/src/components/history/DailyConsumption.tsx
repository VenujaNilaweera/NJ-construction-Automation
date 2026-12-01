'use client';
import { useState } from 'react';
import { Card, IconButton, ReportButton, RouteTabs, Segmented, StatTile, ActionButton } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { EChart } from '@/components/charts/EChart';
import { cumulativeLine, hourlyByLoad, shareDonut, weekBars } from '@/components/charts/options';
import { hourlyAc, hourlyCeb, weekLabels, weekTotals } from '@/lib/mock';

const Legend = ({ items }: { items: { c: string; n: string }[] }) => <span className="as" style={{ display: 'flex', gap: 16, margin: 0 }}>{items.map(i => <span key={i.n} style={{ display: 'flex', alignItems: 'center', gap: 7 }}><i className="sw" style={{ background: i.c }} />{i.n}</span>)}</span>;
const yesterday = [3.1,2.8,2.6,2.5,2.7,3.4,5.2,7.6,9.4,10.1,9.6,9.4,9.2,8.8,8.4,9.0,9.6,10.4,9.2,7.6,5.8,4.6,3.8,3.4];

export function DailyConsumption() {
  const [range, setRange] = useState<'Day' | 'Week' | 'Month'>('Day'); const [fmt, setFmt] = useState<'PDF' | 'Excel' | 'CSV'>('PDF');
  const total = hourlyCeb.reduce((a, b) => a + b, 0); const ac = hourlyAc.reduce((a, b) => a + b, 0); const building = total - ac;
  const buildingHourly = hourlyCeb.map((v, i) => +(v - hourlyAc[i]).toFixed(2));
  return (
    <>
      <div className="tabrow" style={{ marginBottom: 16 }}>
        <RouteTabs active="/history/daily/" items={[{ label: 'Trends', href: '/history/', icon: 'hist' }, { label: 'Daily consumption', href: '/history/daily/', icon: 'bars' }]} />
        <span style={{ flex: 1 }} />
        <IconButton icon="left" label="Previous day" /><span className="tdb" style={{ minWidth: 210, justifyContent: 'center' }}><Icon name="cal" size={18} />Tue, 1 Dec 2026</span><IconButton icon="right" label="Next day" />
        <Segmented items={['Day', 'Week', 'Month'] as const} value={range} onChange={setRange} /><ActionButton icon="dl">Export CSV</ActionButton>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginBottom: 20 }}>
        <StatTile label="TOTAL SO FAR" value={total.toFixed(1)} unit="kWh" sub="00:00 – 11:53" /><StatTile label="PEAK HOUR" value={Math.max(...hourlyCeb).toFixed(1)} unit="kWh" sub="09:00 – 10:00" />
        <StatTile label="VS YESTERDAY" value="+4.2" unit="%" sub="same time of day" /><StatTile label="LARGEST LOAD" value={(building / total * 100).toFixed(1)} unit="%" sub={`Building · ${building.toFixed(1)} kWh`} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gridTemplateRows: 'minmax(0,1.15fr) minmax(0,1fr)', gap: 20, flex: 1, minHeight: 0 }}>
        <Card title="HOURLY CONSUMPTION BY LOAD" right={<Legend items={[{ c: 'var(--c-lift)', n: 'Building' }, { c: 'var(--c-gen)', n: 'AC' }]} />} style={{ gridColumn: 'span 2', padding: '18px 22px' }}><div style={{ flex: 1, minHeight: 0 }}><EChart label="Hourly consumption by load" build={hourlyByLoad(buildingHourly, hourlyAc)} /></div></Card>
        <Card title="SHARE BY LOAD" style={{ padding: '18px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flex: 1, minHeight: 0 }}>
            <div style={{ width: 200, height: 200, flex: 'none' }}><EChart label="Share by load" build={shareDonut([{ name: 'Building', value: +building.toFixed(1) }, { name: 'AC', value: +ac.toFixed(1) }, { name: 'EV charger', value: 0 }], total.toFixed(1))} /></div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {[['Building', building, 'var(--c-lift)'], ['AC', ac, 'var(--c-gen)'], ['EV charger', 0, '#7FBF2A']].map(([n, v, c]) => <div className="lgr" key={n as string}><i className="sw" style={{ background: c as string }} /><span className="lgn">{n}</span><b>{(v as number).toFixed(1)}</b><span className="as" style={{ width: 48, textAlign: 'right', margin: 0 }}>{((v as number) / total * 100).toFixed(1)}%</span></div>)}
            </div>
          </div>
        </Card>
        <Card title="CUMULATIVE kWh" right={<Legend items={[{ c: 'var(--c-lift)', n: 'Today' }, { c: 'var(--mut)', n: 'Yesterday' }]} />} style={{ padding: '18px 22px' }}><div style={{ flex: 1, minHeight: 0 }}><EChart label="Cumulative consumption" build={cumulativeLine(hourlyCeb, yesterday)} /></div></Card>
        <Card title="DAILY TOTALS · LAST 7 DAYS" style={{ padding: '18px 22px' }}><div style={{ flex: 1, minHeight: 0 }}><EChart label="Daily totals" build={weekBars(weekLabels, weekTotals)} /></div></Card>
        <Card title="REPORT" right={<span className="as" style={{ margin: 0 }}>Charts and tables included</span>} style={{ padding: '18px 22px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
            <div className="kk">PERIOD</div><button className="tdb" style={{ width: '100%', justifyContent: 'flex-start' }}><Icon name="cal" size={18} />Today · Tue 1 Dec 2026</button>
            <div className="kk">FORMAT</div><Segmented items={['PDF', 'Excel', 'CSV'] as const} value={fmt} onChange={setFmt} />
            <ReportButton icon="dl" style={{ justifyContent: 'center', marginTop: 'auto', height: 48 }}>Generate report</ReportButton>
          </div>
        </Card>
      </div>
    </>
  );
}
