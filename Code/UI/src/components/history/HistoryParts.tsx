'use client';
import { useState } from 'react';
import type { HistoryMetric, HistoryRange, HistorySource, TrendData } from '@/lib/types';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ActionButton, Card, Check, RouteTabs, Segmented, StatTile } from '@/components/ui/primitives';
import { EChart } from '@/components/charts/EChart';
import { trendChart } from '@/components/charts/options';

export const HistoryTabs = ({ active }: { active: '/history/' | '/history/daily/' }) => (
  <div className="tabrow"><RouteTabs active={active} items={[{ label: 'Device trends', href: '/history/', icon: 'hist' }, { label: 'Electricity use', href: '/history/daily/', icon: 'bars' }]} /></div>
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

const RANGES = ['Today', 'Week', 'Month'] as const;
const toRange = (r: (typeof RANGES)[number]): HistoryRange => r.toLowerCase() as HistoryRange;
const Legend = ({ items }: { items: { c: string; n: string; o?: number }[] }) => <span className="as" style={{ display: 'flex', gap: 18, margin: 0 }}>{items.map(i => <span key={i.n} style={{ display: 'flex', alignItems: 'center', gap: 7 }}><i className="sw" style={{ background: i.c, opacity: i.o }} />{i.n}</span>)}</span>;

/**
 * Trends for one device. Only the metrics that make sense for that device are offered (`source.metrics`).
 * Week / Month of an amount (used, litres, minutes) can be compared with the previous week / month as paired bars.
 * `load` returns the data: sample data today, an API call later.
 */
export function TrendPanel({ source, load }: { source: HistorySource; load: (metric: HistoryMetric, range: HistoryRange) => TrendData }) {
  const [metricId, setMetricId] = useState(source.metrics[0].id); const [rangeLabel, setRangeLabel] = useState<(typeof RANGES)[number]>('Today'); const [compare, setCompare] = useState(false);
  const metric = source.metrics.find(m => m.id === metricId) ?? source.metrics[0];
  const intradayOnly = source.id === 'wmeter';
  const range = intradayOnly ? 'today' : toRange(rangeLabel);
  const canCompare = metric.comparable && range !== 'today'; const comparing = canCompare && compare;
  const t = load(metric, range); const noData = t.current.every(v => v === null);
  const nowAt = range === 'today' ? t.current.reduce<number>((r, v, i) => (v === null ? r : i), -1) : null;
  const labels = source.metrics.map(m => m.label);
  const sub = comparing ? `${t.granularity} · ${t.periodText} compared with ${t.previousText}` : `${t.granularity} · ${range === 'today' ? 'Today' : range === 'week' ? 'Last 7 days' : 'Last 30 days'}, ${t.periodText}`;
  return (
    <Card style={{ gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div><div className="an" style={{ fontSize: 24 }}>{source.name} · {metric.label}</div><div className="as" style={{ fontSize: 15 }}>{sub}</div></div>
        <div style={{ marginLeft: 'auto' }}><ActionButton icon="dl">Export CSV</ActionButton></div>
      </div>
      {!intradayOnly && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {labels.length > 1 && <Segmented items={labels as readonly string[]} value={metric.label} onChange={l => { setMetricId(source.metrics[labels.indexOf(l)].id); }} />}
          <span style={{ flex: 1 }} />
          {canCompare && <Check checked={compare} onChange={setCompare} label={`Compare with last ${range}`} />}
          <Segmented items={RANGES} value={rangeLabel} onChange={setRangeLabel} />
        </div>
      )}
      <div className="as" style={{ margin: '-6px 0 0', display: 'flex', alignItems: 'center', gap: 8, fontSize: 15 }}><Icon name="info" size={16} />{metric.hint}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14 }}>{t.stats.map(s => <StatTile key={s.label} label={s.label} value={s.value} unit={s.unit} sub={s.sub} />)}</div>
      <div className="chartbox" style={{ position: 'relative', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '4px 10px 0', minHeight: 24 }}>
          {comparing ? <Legend items={[{ c: 'var(--c-lift)', n: t.currentName }, { c: 'var(--mut)', n: t.previousName, o: 0.45 }]} /> : t.partialLast && metric.chart === 'bars' ? <span className="as" style={{ margin: 0 }}>Faded bar = still in progress</span> : null}
        </div>
        <div style={{ flex: 1, minHeight: 0 }}>
          {noData ? <div className="as" style={{ margin: 0, height: '100%', display: 'grid', placeItems: 'center', fontSize: 16 }}>No data recorded for this period.</div>
            : <EChart label={`${source.name} ${metric.label}`} depKey={`${source.id}|${metric.id}|${range}|${comparing}`} build={trendChart(t, metric, comparing, nowAt)} />}
        </div>
      </div>
    </Card>
  );
}
