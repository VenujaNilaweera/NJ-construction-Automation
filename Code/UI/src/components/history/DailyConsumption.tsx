'use client';
import { useState } from 'react';
import { Card, ReportButton, RouteTabs, Segmented, StatTile } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { EChart } from '@/components/charts/EChart';
import { loadChart, loadDonut, runningChart } from '@/components/charts/options';
import { historyApi } from '@/lib/api/client';
import { ExportMenu } from './ExportMenu';
import { useLoaded } from '@/lib/api/useLoaded';
import type { HistoryRange } from '@/lib/types';

const Legend = ({ items }: { items: { c: string; n: string; o?: number }[] }) => <span className="as" style={{ display: 'flex', gap: 16, margin: 0 }}>{items.map(i => <span key={i.n} style={{ display: 'flex', alignItems: 'center', gap: 7 }}><i className="sw" style={{ background: i.c, opacity: i.o }} />{i.n}</span>)}</span>;
const RANGES = ['Day', 'Week', 'Month'] as const;
const KEYS: Record<(typeof RANGES)[number], HistoryRange> = { Day: 'today', Week: 'week', Month: 'month' };

/** Electricity use: how much the building used, who used it, and the running total against the previous period. */
export function DailyConsumption() {
  const [rangeLabel, setRangeLabel] = useState<(typeof RANGES)[number]>('Day');
  const [problem, setProblem] = useState<string>();
  const range = KEYS[rangeLabel]; const per = range === 'today' ? 'HOUR' : 'DAY';
  const { data: e, error } = useLoaded(range, () => historyApi.electricity(range));
  if (!e) return <div className="as" style={{ fontSize: 16 }}>{error ?? 'Loading…'}</div>;
  const nowAt = range === 'today' ? e.building.reduce<number>((r, v, i) => (v === null ? r : i), -1) : null;
  const loads = [{ n: 'Building', v: e.buildingKwh, c: 'var(--c-lift)' }, { n: 'AC', v: e.acKwh, c: 'var(--c-gen)' }];
  const prevLabel = range === 'today' ? 'Yesterday' : e.previousName;
  return (
    <>
      <div className="tabrow" style={{ marginBottom: 16 }}>
        <RouteTabs active="/history/daily/" items={[{ label: 'Device trends', href: '/history/', icon: 'hist' }, { label: 'Electricity use', href: '/history/daily/', icon: 'bars' }]} />
        <span style={{ flex: 1 }} />
        <span className="tdb" style={{ cursor: 'default' }}><Icon name="cal" size={18} />{range === 'today' ? 'Today · ' : range === 'week' ? 'Last 7 days · ' : 'Last 30 days · '}{e.periodText}</span>
        <Segmented items={RANGES} value={rangeLabel} onChange={setRangeLabel} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginBottom: 20 }}>
        {e.stats.map(s => <StatTile key={s.label} label={s.label} value={s.value} unit={s.unit} sub={s.sub} />)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gridTemplateRows: 'minmax(0,1.15fr) minmax(300px,1fr)', gap: 20, flex: 1, minHeight: 0 }}>
        <Card title={`ELECTRICITY USED EACH ${per}`} right={<Legend items={loads.map(l => ({ c: l.c, n: l.n }))} />} style={{ gridColumn: 'span 2', padding: '18px 22px' }}>
          <div style={{ flex: 1, minHeight: 0 }}><EChart label={`Electricity used each ${per.toLowerCase()}, by load`} depKey={`${range}|${e.total}`} build={loadChart(e, nowAt)} /></div>
        </Card>
        <Card title="WHO IS USING THE ELECTRICITY" style={{ padding: '18px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flex: 1, minHeight: 0 }}>
            <div style={{ width: 200, height: 200, flex: 'none' }}>
              <EChart label="Share of electricity by load" depKey={`${range}|${e.total}`} build={loadDonut(loads.filter(l => l.v > 0).map(l => ({ name: l.n, value: +l.v.toFixed(1) })), e.total.toFixed(1), p => [p.lift, p.gen])} />
            </div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {loads.map(l => (
                <div className="lgr" key={l.n} style={l.v > 0 ? undefined : { opacity: 0.55 }}>
                  <i className="sw" style={{ background: l.c }} /><span className="lgn">{l.n}</span>
                  {l.v > 0 ? <><b>{l.v.toFixed(1)}</b><span className="as" style={{ width: 48, textAlign: 'right', margin: 0 }}>{((l.v / e.total) * 100).toFixed(1)}%</span></> : <span className="as" style={{ margin: 0 }}>not recorded</span>}
                </div>
              ))}
              <div className="as" style={{ margin: 0, fontSize: 13 }}>Building = everything except AC.</div>
            </div>
          </div>
        </Card>
        <Card title="RUNNING TOTAL" right={<Legend items={[{ c: 'var(--c-lift)', n: e.currentName }, { c: 'var(--mut)', n: prevLabel, o: 0.6 }]} />} style={{ gridColumn: 'span 2', padding: '18px 22px' }}>
          <div className="as" style={{ margin: '0 0 4px' }}>Electricity added up over the period, so you can see if today is running above or below the one before.</div>
          <div style={{ flex: 1, minHeight: 0 }}><EChart label="Running total of electricity used" depKey={`${range}|${e.total}`} build={runningChart({ ...e, previousName: prevLabel })} /></div>
        </Card>
        <Card title="REPORT" right={<span className="as" style={{ margin: 0 }}>Excel file</span>} style={{ padding: '18px 22px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0 }}>
            <div className="kk">PERIOD</div><div className="tdb" style={{ width: '100%', justifyContent: 'flex-start', cursor: 'default' }}><Icon name="cal" size={18} />{e.periodText}</div>
            <div className="as" style={{ margin: 0 }}>{problem ?? 'Pick Summary for totals per day, or Detailed for all the data.'}</div>
            <div style={{ marginTop: 'auto' }}><ExportMenu source="all" range={range} onProblem={setProblem} block /></div>
          </div>
        </Card>
      </div>
    </>
  );
}
