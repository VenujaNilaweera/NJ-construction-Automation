import type { EChartsOption } from 'echarts';
import type { Palette } from './EChart';
const hours = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
const axis = (p: Palette) => ({ axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: p.mut, fontSize: 12 } });
const grid = { left: 44, right: 12, top: 18, bottom: 30 };
const yAxis = (p: Palette, max?: number): EChartsOption['yAxis'] => ({ type: 'value', max, ...axis(p), splitLine: { lineStyle: { color: p.line } } });
const pad = (a: number[]) => [...a, ...Array(24 - a.length).fill(null)];

/** History › Trends: hourly consumption bars with a "now" marker and a faded partial last hour. */
export const hourlyTrend = (values: number[]) => (p: Palette): EChartsOption => ({
  grid, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: v => `${v} kWh` },
  xAxis: { type: 'category', data: hours, ...axis(p), axisLabel: { color: p.mut, interval: 2 } }, yAxis: yAxis(p, 12),
  series: [{ type: 'bar', barWidth: 26, data: pad(values).map((v, i) => v === null ? null : i === values.length - 1 ? { value: v, itemStyle: { opacity: .5 } } : v) as never, itemStyle: { color: p.lift, borderRadius: [5, 5, 0, 0] },
    markLine: { symbol: 'none', silent: true, lineStyle: { color: p.now, type: 'dashed' }, label: { color: p.now, formatter: 'Now' }, data: [{ xAxis: values.length - 1 }] } }],
});
/** Daily consumption › hourly stacked by load. */
export const hourlyByLoad = (building: number[], ac: number[]) => (p: Palette): EChartsOption => ({
  grid, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: v => `${v} kWh` },
  xAxis: { type: 'category', data: hours, ...axis(p), axisLabel: { color: p.mut, interval: 2 } }, yAxis: yAxis(p, 12),
  series: [
    { name: 'Building', type: 'bar', stack: 'load', barWidth: 28, data: pad(building) as never, itemStyle: { color: p.lift } },
    { name: 'AC', type: 'bar', stack: 'load', barWidth: 28, data: pad(ac) as never, itemStyle: { color: p.gen, borderRadius: [4, 4, 0, 0] } },
  ],
});
export const shareDonut = (parts: { name: string; value: number }[], total: string) => (p: Palette): EChartsOption => ({
  tooltip: { trigger: 'item', valueFormatter: v => `${v} kWh` },
  series: [{ type: 'pie', radius: ['62%', '84%'], padAngle: 2, itemStyle: { borderRadius: 4 }, color: [p.lift, p.gen, '#7FBF2A'],
    label: { show: true, position: 'center', formatter: `{v|${total}}\n{u|kWh today}`, rich: { v: { fontSize: 32, fontWeight: 700, color: p.txt }, u: { fontSize: 12, color: p.mut } } }, labelLine: { show: false }, emphasis: { label: { show: true } }, data: parts }],
});
const cumul = (a: number[]) => a.reduce<number[]>((r, x) => [...r, (r.at(-1) ?? 0) + x], []);
export const cumulativeLine = (today: number[], yesterday: number[]) => (p: Palette): EChartsOption => ({
  grid: { ...grid, left: 38 }, tooltip: { trigger: 'axis' }, xAxis: { type: 'category', data: hours, ...axis(p), axisLabel: { color: p.mut, interval: 5 } }, yAxis: yAxis(p, 180),
  series: [
    { name: 'Yesterday', type: 'line', showSymbol: false, lineStyle: { type: 'dashed', width: 2, color: p.mut }, data: cumul(yesterday) },
    { name: 'Today', type: 'line', showSymbol: false, lineStyle: { width: 3, color: p.lift }, areaStyle: { color: p.lift, opacity: .14 }, itemStyle: { color: p.lift }, data: cumul(today) },
  ],
});
export const weekBars = (labels: string[], totals: number[]) => (p: Palette): EChartsOption => ({
  grid: { ...grid, left: 38 }, tooltip: { trigger: 'axis', valueFormatter: v => `${v} kWh` }, xAxis: { type: 'category', data: labels, ...axis(p) }, yAxis: yAxis(p, 180),
  series: [{ type: 'bar', barWidth: 36, data: totals.map((v, i) => i === totals.length - 1 ? { value: v, itemStyle: { opacity: .5 } } : v) as never, itemStyle: { color: p.lift, borderRadius: [5, 5, 0, 0] } }],
});
