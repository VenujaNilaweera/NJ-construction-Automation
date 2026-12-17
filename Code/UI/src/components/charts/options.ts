import type { EChartsOption } from 'echarts';
import type { Palette } from './EChart';
import type { ElectricityData, HistoryMetric, TrendData } from '@/lib/types';
const axis = (p: Palette) => ({ axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: p.mut, fontSize: 12 } });
const grid = { left: 44, right: 12, top: 18, bottom: 30 };

/* ───────── History (data-driven) ───────── */
type Row = { dataIndex: number; seriesName?: string; value?: number | null; color?: string };
const fmtV = (v: number | null | undefined, unit: string) => (v === null || v === undefined ? 'no data' : `${v.toLocaleString('en', { maximumFractionDigits: 1 })}${unit ? ' ' + unit : ''}`);
const lastIdx = (a: (number | null)[]) => a.reduce<number>((r, v, i) => (v === null ? r : i), -1);
const xAxisFor = (t: { labels: string[] }, p: Palette): EChartsOption['xAxis'] => ({
  type: 'category', data: t.labels, ...axis(p), axisLabel: { color: p.mut, fontSize: 12, interval: t.labels.length > 24 ? 2 : t.labels.length > 7 ? 4 : 0 },
});
const yName = (unit: string, p: Palette) => ({ name: unit, nameLocation: 'end' as const, nameTextStyle: { color: p.mut, fontSize: 12, align: 'left' as const, padding: [0, 0, 6, -34] } });

/** Trends: amounts as bars (paired with the previous period when `compare`), readings as a line. */
export const trendChart = (t: TrendData, metric: HistoryMetric, compare: boolean, nowAt: number | null) => (p: Palette): EChartsOption => {
  const now = nowAt === null ? [] : [{ xAxis: nowAt }];
  const nowLine = { symbol: 'none', silent: true, lineStyle: { color: p.now, type: 'dashed' as const }, label: { color: p.now, formatter: 'Now' } };
  const tooltip = {
    trigger: 'axis' as const, axisPointer: { type: 'shadow' as const },
    formatter: (raw: unknown) => {
      const rows = raw as Row[]; const i = rows[0].dataIndex; const cur = t.current[i]; const prev = t.previous?.[i];
      const partial = t.partialLast && i === lastIdx(t.current);
      const dot = (c?: string) => `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${c};margin-right:6px"></span>`;
      const head = `<b>${t.labels[i]}</b>`;
      const lines = rows.map(r => `${dot(r.color)}${r.seriesName}${r.seriesName === t.previousName ? ` (${t.previousLabels[i]})` : ''}: <b>${fmtV(r.value, t.unit)}</b>${r.seriesName === t.currentName && partial ? ' so far' : ''}`);
      const change = compare && cur !== null && cur !== undefined && prev ? `<br/>${partial ? 'Not a full day yet' : `${cur >= prev ? '+' : '−'}${Math.abs(((cur - prev) / prev) * 100).toFixed(0)}% compared with ${t.previousName.toLowerCase()}`}` : '';
      return `${head}<br/>${lines.join('<br/>')}${change}`;
    },
  };
  const li = lastIdx(t.current);
  if (metric.chart === 'line') {
    const lim = metric.limit;
    const fromZero = metric.id !== 'voltage' && metric.id !== 'now' && !lim; // power and current fill up from 0; voltage is zoomed to its range
    const few = t.current.filter(v => v !== null).length < 3; // a lone point has no line, so mark it
    const fade = { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: `${p.lift}73` }, { offset: 1, color: `${p.lift}05` }] };
    return {
      animation: false, // redrawn every time new minutes arrive
      grid: { ...grid, top: 30, left: 52, right: 24 },
      tooltip: { trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: p.mut } }, valueFormatter: v => fmtV(v as number | null, t.unit) },
      xAxis: { type: 'category', boundaryGap: false, data: t.labels, ...axis(p), axisLabel: { color: p.mut, fontSize: 12, hideOverlap: true } },
      yAxis: { type: 'value', scale: !fromZero, ...axis(p), splitLine: { lineStyle: { color: p.line } }, ...yName(t.unit, p),
        min: fromZero ? 0 : (v: { min: number }) => Math.floor(lim ? Math.min(v.min, lim.value) : v.min - 1),
        max: fromZero ? undefined : (v: { max: number }) => Math.ceil(lim ? Math.max(v.max, lim.value) : v.max + 1) },
      series: [{ name: metric.label, type: 'line', showSymbol: few, symbolSize: 7, smooth: 0.35, smoothMonotone: 'x', connectNulls: false, data: t.current as never,
        lineStyle: { width: 2, color: p.lift }, itemStyle: { color: p.lift }, areaStyle: { color: fade as never, origin: 'start' },
        markLine: lim ? { symbol: 'none', silent: true, data: [{ yAxis: lim.value, lineStyle: { color: p.gen, type: 'dashed' }, label: { color: p.gen, formatter: lim.label, position: 'insideEndTop' } }] } as never : undefined }],
    };
  }
  const dense = t.labels.length > 24; const w = compare ? (dense ? 7 : t.labels.length > 7 ? 9 : 22) : dense ? 12 : t.labels.length > 7 ? 20 : 40;
  const cur = { name: t.currentName, type: 'bar' as const, barWidth: w, barGap: '12%', data: t.current.map((v, i) => (v !== null && t.partialLast && i === li ? { value: v, itemStyle: { opacity: .5 } } : v)) as never, itemStyle: { color: p.lift, borderRadius: [4, 4, 0, 0] }, markLine: nowAt === null ? undefined : { ...nowLine, data: now } as never };
  const prev = t.previous && compare ? [{ name: t.previousName, type: 'bar' as const, barWidth: w, data: t.previous as never, itemStyle: { color: p.mut, opacity: .45, borderRadius: [4, 4, 0, 0] } }] : [];
  return { grid: { ...grid, top: 30, left: 52 }, tooltip, xAxis: xAxisFor(t, p), yAxis: { type: 'value', ...axis(p), splitLine: { lineStyle: { color: p.line } }, ...yName(t.unit, p) }, series: [...prev, cur] };
};

/** Electricity use: stacked by load (building / AC). */
export const loadChart = (e: ElectricityData, nowAt: number | null) => (p: Palette): EChartsOption => {
  const dense = e.labels.length > 24; const w = dense ? 12 : e.labels.length > 7 ? 24 : 44;
  const li = lastIdx(e.building);
  const mk = (name: string, data: (number | null)[], color: string, top?: boolean) => ({ name, type: 'bar' as const, stack: 'load', barWidth: w, data: data.map((v, i) => (v !== null && i === li ? { value: v, itemStyle: { opacity: .5 } } : v)) as never, itemStyle: { color, borderRadius: top ? [4, 4, 0, 0] : 0 } });
  return {
    grid: { ...grid, top: 30, left: 52 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: v => fmtV(v as number | null, 'kWh') },
    xAxis: xAxisFor(e, p), yAxis: { type: 'value', ...axis(p), splitLine: { lineStyle: { color: p.line } }, ...yName('kWh', p) },
    series: [mk('Building', e.building, p.lift), { ...mk('AC', e.ac, p.gen, true), markLine: nowAt === null ? undefined : { symbol: 'none', silent: true, lineStyle: { color: p.now, type: 'dashed' }, label: { color: p.now, formatter: 'Now' }, data: [{ xAxis: nowAt }] } as never }],
  };
};

/** Running total this period against the previous period. */
export const runningChart = (e: ElectricityData) => (p: Palette): EChartsOption => ({
  grid: { ...grid, top: 30, left: 52 }, tooltip: { trigger: 'axis', valueFormatter: v => fmtV(v as number | null, 'kWh') },
  xAxis: xAxisFor(e, p), yAxis: { type: 'value', ...axis(p), splitLine: { lineStyle: { color: p.line } }, ...yName('kWh', p) },
  series: [
    { name: e.previousName, type: 'line', showSymbol: false, lineStyle: { type: 'dashed', width: 2, color: p.mut }, data: e.runningBefore as never },
    { name: e.currentName, type: 'line', showSymbol: false, connectNulls: false, lineStyle: { width: 3, color: p.lift }, areaStyle: { color: p.lift, opacity: .14 }, itemStyle: { color: p.lift }, data: e.runningNow as never },
  ],
});
export const loadDonut = (parts: { name: string; value: number }[], total: string, p2: (p: Palette) => string[]) => (p: Palette): EChartsOption => ({
  tooltip: { trigger: 'item', valueFormatter: v => fmtV(v as number | null, 'kWh') },
  series: [{ type: 'pie', radius: ['62%', '84%'], padAngle: 2, itemStyle: { borderRadius: 4 }, color: p2(p),
    label: { show: true, position: 'center', formatter: `{v|${total}}\n{u|kWh used}`, rich: { v: { fontSize: 32, fontWeight: 700, color: p.txt }, u: { fontSize: 12, color: p.mut } } }, labelLine: { show: false }, emphasis: { label: { show: true } }, data: parts }],
});
