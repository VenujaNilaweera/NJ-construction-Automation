'use client';
import { useState } from 'react';
import type { HistoryMetric, HistoryRange, HistorySource, TrendData } from '@/lib/types';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ActionButton, Card, Check, RouteTabs, Segmented, StatTile } from '@/components/ui/primitives';
import { EChart } from '@/components/charts/EChart';
import { trendChart } from '@/components/charts/options';
import { useLoaded } from '@/lib/api/useLoaded';
import { ExportMenu } from './ExportMenu';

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
const WATER_RANGES = ['Now', 'Today', 'Week', 'Month'] as const; // Now: the counter climbing, minute by minute
const toRange = (r: (typeof WATER_RANGES)[number]): HistoryRange => r.toLowerCase() as HistoryRange;
const Legend = ({ items }: { items: { c: string; n: string; o?: number }[] }) => <span className="as" style={{ display: 'flex', gap: 18, margin: 0 }}>{items.map(i => <span key={i.n} style={{ display: 'flex', alignItems: 'center', gap: 7 }}><i className="sw" style={{ background: i.c, opacity: i.o }} />{i.n}</span>)}</span>;

/**
 * Trends for one device. Only the metrics that make sense for that device are offered (`source.metrics`).
 * Week / Month of an amount (used, litres, minutes) can be compared with the previous week / month as paired bars.
 * `load` fetches the data from the backend.
 */
export function TrendPanel({ source, load }: { source: HistorySource; load: (metric: HistoryMetric, range: HistoryRange) => Promise<TrendData> }) {
  const [metricId, setMetricId] = useState(source.metrics[0].id); const [rangeLabel, setRangeLabel] = useState<(typeof WATER_RANGES)[number]>('Today'); const [compare, setCompare] = useState(false);
  const [problem, setProblem] = useState<string>();
  const metric = source.metrics.find(m => m.id === metricId) ?? source.metrics[0];
  const range = toRange(rangeLabel);
  const canCompare = metric.comparable && (range === 'week' || range === 'month'); const comparing = canCompare && compare;
  const { data: t, error } = useLoaded(`${source.id}|${metric.id}|${range}`, () => load(metric, range), range === 'now' ? 5000 : 30000);
  if (!t) return <Card><div className="as" style={{ fontSize: 16 }}>{error ?? 'Loading…'}</div></Card>;
  // Now: the live counter is added at the right end, so the line climbs the moment water flows.
  const live = range === 'now' && source.latest !== '—' ? Number.parseFloat(source.latest.replace(/,/g, '')) : null;
  const chart = live === null || !t.labels.length ? t : { ...t, labels: [...t.labels, 'now'], current: [...t.current, live] };
  const noData = chart.current.every(v => v === null);
  // Water today is the PLC counter itself: the same live number as in the list on the left and on the Water screen.
  const stats = source.id === 'wmeter' && (range === 'today' || range === 'now') && source.latest !== '—' && t.stats.length
    ? [{ ...t.stats[0], value: source.latest.replace(/ L$/, ''), sub: 'from the PLC counter' }, ...t.stats.slice(1)] : t.stats;
  const nowAt = range === 'today' ? t.current.reduce<number>((r, v, i) => (v === null ? r : i), -1) : null;
  const labels = source.metrics.map(m => m.label);
  // Water: the meter counts again from zero at midnight, so a day's litres are its last reading.
  const hint = metric.id === 'volume' ? (range === 'now' ? 'Today\u2019s counter as it climbs. The right end is the live number.' : range === 'today' ? 'Litres per hour as recorded. So far today is the number on the PLC counter.' : 'Litres each day. The meter counts again from zero at midnight, so each bar is the total of that day.') : metric.hint;
  const sub = comparing ? `${t.granularity} · ${t.periodText} compared with ${t.previousText}` : `${t.granularity} · ${range === 'today' || range === 'now' ? 'Today' : range === 'week' ? 'Last 7 days' : 'Last 30 days'}, ${t.periodText}`;
  return (
    <Card style={{ gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div><div className="an" style={{ fontSize: 24 }}>{source.name} · {metric.label}</div><div className="as" style={{ fontSize: 15 }}>{problem ?? sub}</div></div>
        <div style={{ marginLeft: 'auto' }}><ExportMenu source={source.id} range={range === 'now' ? 'today' : range} onProblem={setProblem} /></div>
      </div>
      {(
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {labels.length > 1 && <Segmented items={labels as readonly string[]} value={metric.label} onChange={l => { setMetricId(source.metrics[labels.indexOf(l)].id); }} />}
          <span style={{ flex: 1 }} />
          {canCompare && <Check checked={compare} onChange={setCompare} label={`Compare with last ${range}`} />}
          <Segmented items={source.id === 'wmeter' ? WATER_RANGES : RANGES} value={rangeLabel} onChange={setRangeLabel} />
        </div>
      )}
      <div className="as" style={{ margin: '-6px 0 0', display: 'flex', alignItems: 'center', gap: 8, fontSize: 15 }}><Icon name="info" size={16} />{hint}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14 }}>{stats.map(s => <StatTile key={s.label} label={s.label} value={s.value} unit={s.unit} sub={s.sub} />)}</div>
      <div className="chartbox" style={{ position: 'relative', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '4px 10px 0', minHeight: 24 }}>
          {comparing ? <Legend items={[{ c: 'var(--c-lift)', n: t.currentName }, { c: 'var(--mut)', n: t.previousName, o: 0.45 }]} /> : t.partialLast && metric.chart === 'bars' ? <span className="as" style={{ margin: 0 }}>Faded bar = still in progress</span> : null}
        </div>
        <div style={{ flex: 1, minHeight: 0 }}>
          {noData ? <div className="as" style={{ margin: 0, height: '100%', display: 'grid', placeItems: 'center', fontSize: 16 }}>No data recorded for this period.</div>
            : <EChart label={`${source.name} ${metric.label}`} depKey={`${source.id}|${metric.id}|${range}|${comparing}|${chart.labels.length}|${chart.current[chart.current.length - 1]}`} build={trendChart(chart, range === 'now' ? { ...metric, id: 'now', chart: 'line' } : metric, comparing, nowAt)} />}
        </div>
      </div>
    </Card>
  );
}
