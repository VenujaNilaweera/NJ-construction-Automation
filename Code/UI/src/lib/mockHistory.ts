// SAMPLE history data for the History screen (replace with API hooks: GET /history?source&metric&range).
// Shapes are the contract in lib/types.ts (HistorySource, TrendData, ElectricityData).
import type { ElectricityData, HistoryMetric, HistoryRange, HistorySource, TrendData, TrendStat } from './types';
import { hourlyAc, hourlyCeb, water, weekTotals } from './mock';

/* ───────── sample clock: Tue 1 Dec 2026, 11:53 ───────── */
const NOW = Date.UTC(2026, 11, 1);
const NOW_H = 12; // hours with data today (00:00 – 11:53); the last one is the current, partial hour
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayAt = (back: number) => new Date(NOW - back * 864e5);
const dm = (d: Date) => `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
const dayLabel = (back: number) => `${WD[dayAt(back).getUTCDay()]} ${dayAt(back).getUTCDate()}`;
const span = (n: number, offset = 0) => `${dm(dayAt(n - 1 + offset))} – ${dm(dayAt(offset))}`;
const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
const rnd = (i: number, s: number) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
const r1 = (n: number) => Math.round(n * 10) / 10;
const sum = (a: (number | null)[]) => a.reduce<number>((t, v) => t + (v ?? 0), 0);
const pad = (a: number[]) => [...a, ...Array<null>(24 - a.length).fill(null)];

/* ───────── devices ───────── */
type Kind = 'energy' | 'water' | 'tank' | 'sump' | 'pump' | 'valve' | 'temp';
interface Spec { kind: Kind; seed: number; daily: number; weekend: number; today: number[]; yday: number[]; volt?: number; amps?: number; dayDiv?: number }
const YDAY = [3.1, 2.8, 2.6, 2.5, 2.7, 3.4, 5.2, 7.6, 9.4, 10.1, 9.6, 9.4, 9.2, 8.8, 8.4, 9.0, 9.6, 10.4, 9.2, 7.6, 5.8, 4.6, 3.8, 3.4].map(v => r1(v * 0.77));
const sunCurve = (h: number, k: number) => (h < 6 || h > 18 ? 0 : r1(Math.sin(((h - 6) / 12) * Math.PI) * 8.6 * (0.9 + 0.2 * rnd(h, k))));
const zeros = (n: number) => Array<number>(n).fill(0);
// Illustrative hourly split of the totals shared with the Water screen.
function sampleInletHours(total: string): number[] {
  const litres = Number(total.replace(/,/g, ''));
  const shares = [0, 0, 0, 0, 0, 2, 20, 30, 23, 12, 7, 6];
  const hours = shares.map(share => r1(litres * share / 100));
  hours[hours.length - 1] = r1(hours[hours.length - 1] + litres - sum(hours));
  return hours;
}

const SPECS: Record<string, Spec> = {
  ceb: { kind: 'energy', seed: 1, daily: 150, weekend: 0.75, today: hourlyCeb, yday: YDAY, volt: 420.3, amps: 2.3 },
  acs: { kind: 'energy', seed: 2, daily: 62, weekend: 0.8, today: hourlyAc, yday: YDAY.map(v => r1(v * 0.42)), volt: 419.1, amps: 2.3 },
  solar: { kind: 'energy', seed: 3, daily: 64, weekend: 1, today: Array.from({ length: NOW_H }, (_, h) => sunCurve(h, 3) * 0.0), yday: Array.from({ length: 24 }, (_, h) => sunCurve(h, 5)), volt: 418.6, amps: 2.4 },
  gen: { kind: 'energy', seed: 4, daily: 3, weekend: 1, today: zeros(NOW_H), yday: zeros(24), volt: 397.9, amps: 2.4 },
  car: { kind: 'energy', seed: 5, daily: 13, weekend: 1.1, today: zeros(NOW_H), yday: Array.from({ length: 24 }, (_, h) => (h >= 18 && h <= 21 ? 3.4 : 0)), volt: 233.7, amps: 4.3 },
  wmeter: { kind: 'water', seed: 6, daily: 520, weekend: 1.15, today: sampleInletHours(water.meter.todayL), yday: [...sampleInletHours(water.meter.yesterdayL), ...zeros(24 - NOW_H)] },
  tank: { kind: 'tank', seed: 7, daily: 0.95, weekend: 1, today: [], yday: [] },
  sump: { kind: 'sump', seed: 8, daily: 82, weekend: 1, today: [], yday: [] },
  pump: { kind: 'pump', seed: 9, daily: 1.2, weekend: 1, dayDiv: 60, today: [0, 0, 0, 0, 0, 0, 32, 24, 0, 0, 0, 0], yday: [0, 0, 0, 0, 0, 0, 30, 26, 0, 0, 0, 0, 0, 0, 0, 0, 0, 22, 28, 0, 0, 0, 0, 0] },
  valve: { kind: 'valve', seed: 10, daily: 0.5, weekend: 1.4, dayDiv: 60, today: [0, 0, 0, 0, 0, 0, 20, 0, 0, 0, 0, 0], yday: [0, 0, 0, 0, 0, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 15, 0, 0, 0, 0, 0] },
  server: { kind: 'temp', seed: 11, daily: 25.4, weekend: 1, today: [], yday: [] },
};
SPECS.total = SPECS.ceb;

/** Value per day, `back` days ago (0 = today so far). Amounts are sums, readings are averages. */
function dailyAmount(sp: Spec, id: string, back: number) {
  const div = sp.dayDiv ?? 1;
  if (back === 0) return r1(sum(sp.today) / div);
  if (back === 1) return r1(sum(sp.yday) / div);
  if (id === 'ceb' || id === 'total') return back <= 6 ? weekTotals[6 - back] : r1(sp.daily * (0.85 + 0.3 * rnd(back, sp.seed)) * (isWeekend(back) ? sp.weekend : 1));
  return r1(sp.daily * (isWeekend(back) ? sp.weekend : 1) * (0.78 + 0.44 * rnd(back, sp.seed)));
}
const isWeekend = (back: number) => [0, 6].includes(dayAt(back).getUTCDay());

/* ───────── metrics shown per device ───────── */
const M = {
  energy: (label: string): HistoryMetric => ({ id: 'energy', label, unit: 'kWh', chart: 'bars', comparable: true, hint: 'kWh is the amount of electricity used.' }),
  power: { id: 'power', label: 'Power now', unit: 'kW', chart: 'line', comparable: false, hint: 'kW is how hard it is working at that moment.' } as HistoryMetric,
  voltage: { id: 'voltage', label: 'Voltage', unit: 'V', chart: 'line', comparable: false, hint: 'Should stay steady. Big dips can damage equipment.' } as HistoryMetric,
  current: { id: 'current', label: 'Current', unit: 'A', chart: 'line', comparable: false, hint: 'Amps drawn by the load. A sudden rise means a heavier load.' } as HistoryMetric,
  volume: { id: 'volume', label: 'Water pumped into tank', unit: 'L', chart: 'bars', comparable: true, hint: 'Litres measured at the tank inlet, grouped by hour.' } as HistoryMetric,
  tank: { id: 'level', label: 'Water level', unit: 'm', chart: 'line', comparable: false, hint: 'Height of water in the overhead tank.', limit: { value: 0.3, label: 'Low level 0.3 m' } } as HistoryMetric,
  sump: { id: 'level', label: 'Water level', unit: '%', chart: 'line', comparable: false, hint: 'How full the sump is.', limit: { value: 20, label: 'Low level 20 %' } } as HistoryMetric,
  runtime: (what: string): HistoryMetric => ({ id: 'runtime', label: `Time ${what}`, unit: 'min', chart: 'bars', comparable: true, hint: `How long it was ${what}.` }),
  starts: { id: 'starts', label: 'Starts', unit: '', chart: 'bars', comparable: true, hint: 'Many starts in a short time wear the pump out.' } as HistoryMetric,
  temp: { id: 'temp', label: 'Temperature', unit: '°C', chart: 'line', comparable: false, hint: 'Server room air temperature.', limit: { value: 27, label: 'High alarm 27 °C' } } as HistoryMetric,
};
const meter = (label: string) => [M.energy(label), M.power, M.voltage, M.current];

export const historySources: HistorySource[] = [
  { id: 'wmeter', group: 'UTILITY', icon: 'gauge', name: 'Water Meter', latest: `${water.meter.todayL} L`, metrics: [M.volume] },
  { id: 'ceb', group: 'ENERGY', icon: 'zap', name: 'Mains power (CEB)', latest: '80.4 kWh', metrics: meter('Electricity used') },
  { id: 'solar', group: 'ENERGY', icon: 'sun', name: 'Solar', latest: '0.0 kWh', metrics: meter('Electricity made') },
  { id: 'gen', group: 'ENERGY', icon: 'plug', name: 'Generator', latest: '0.0 kWh', metrics: meter('Electricity made') },
  { id: 'car', group: 'ENERGY', icon: 'car', name: 'Car Charger', latest: '0.0 kWh', metrics: meter('Electricity used') },
  { id: 'acs', group: 'ENERGY', icon: 'wind', name: 'AC', latest: '23.8 kWh', metrics: meter('Electricity used') },
  { id: 'total', group: 'ENERGY', icon: 'bars', name: 'Total electricity used', latest: '80.4 kWh', metrics: [M.energy('Electricity used')] },
];

/* ───────── series ───────── */
type Series = (number | null)[];
const lineVal = (sp: Spec, id: string, metric: string, h: number, k: number) => {
  if (sp.kind === 'energy') {
    const kw = (sp.today[h] ?? 0) * (1 + 0.04 * (rnd(h, k) - 0.5));
    return metric === 'voltage' ? r1(sp.volt! + 3 * (rnd(h, k + 1) - 0.5)) : metric === 'current' ? r1(kw * sp.amps!) : r1(kw);
  }
  if (sp.kind === 'water') return r1((sp.today[h] ?? 0) / 60);
  if (sp.kind === 'tank') return +(h === NOW_H - 1 ? 1.0 : 0.72 + 0.46 * ((h * 1.9 + k) % 6) / 6).toFixed(2);
  if (sp.kind === 'sump') return h === NOW_H - 1 ? 88 : Math.round(66 + 26 * rnd(h, k));
  return h === NOW_H - 1 ? 26.0 : r1(24.6 + 1.4 * Math.sin(((h - 6) / 24) * Math.PI * 2) + 0.3 * rnd(h, k));
};
const dailyLine = (sp: Spec, id: string, metric: string, back: number) => {
  if (sp.kind === 'energy') {
    const kw = dailyAmount(sp, id, back) / (back === 0 ? NOW_H : 24);
    return metric === 'voltage' ? r1(sp.volt! + 3 * (rnd(back, sp.seed + 4) - 0.5)) : metric === 'current' ? r1(kw * sp.amps!) : r1(kw);
  }
  if (sp.kind === 'water') return r1(dailyAmount(sp, id, back) / (back === 0 ? 720 : 1440));
  if (sp.kind === 'tank') return +(0.82 + 0.2 * rnd(back, sp.seed)).toFixed(2);
  if (sp.kind === 'sump') return Math.round(70 + 20 * rnd(back, sp.seed));
  return r1(24.8 + 1.2 * rnd(back, sp.seed));
};
const startsOf = (mins: number) => (mins > 0 ? 1 : 0);

function build(id: string, metric: HistoryMetric, range: HistoryRange): TrendData {
  const sp = SPECS[id]; const isLine = metric.chart === 'line'; const unit = metric.id === 'runtime' && range !== 'today' ? 'h' : metric.unit;
  let labels: string[]; let previousLabels: string[]; let current: Series; let previous: Series | undefined;
  if (range === 'today') {
    labels = HOURS; previousLabels = HOURS;
    if (isLine) { current = pad(Array.from({ length: NOW_H }, (_, h) => lineVal(sp, id, metric.id, h, sp.seed))); previous = undefined; }
    else {
      const f = (a: number[]) => (metric.id === 'starts' ? a.map(startsOf) : a);
      current = pad(f(sp.today)); previous = f(sp.yday);
    }
  } else {
    const n = range === 'week' ? 7 : 30;
    const backs = Array.from({ length: n }, (_, i) => n - 1 - i);
    labels = backs.map(b => (range === 'week' ? dayLabel(b) : dm(dayAt(b)))); previousLabels = backs.map(b => (range === 'week' ? dayLabel(b + n) : dm(dayAt(b + n))));
    const val = (b: number) => (isLine ? dailyLine(sp, id, metric.id, b) : metric.id === 'starts' ? Math.max(1, Math.round((dailyAmount(sp, id, b) * 60) / 28)) : dailyAmount(sp, id, b));
    current = backs.map(val); previous = isLine ? undefined : backs.map(b => val(b + n));
  }
  const names = { today: ['Today', 'Yesterday'], week: ['This week', 'Last week'], month: ['This month', 'Last month'] }[range];
  const periodText = range === 'today' ? 'Tue 1 Dec 2026' : span(range === 'week' ? 7 : 30);
  const previousText = range === 'today' ? 'Mon 30 Nov' : span(range === 'week' ? 7 : 30, range === 'week' ? 7 : 30);
  return { labels, previousLabels, current, previous, partialLast: true, unit, granularity: isLine ? (range === 'today' ? 'Each hour' : 'Daily average') : range === 'today' ? 'Each hour' : 'Each day', periodText, previousText, currentName: names[0], previousName: names[1], stats: stats(metric, range, current, previous, labels, unit) };
}

const nf = (v: number, unit: string) => (['L', '', 'min', 'h'].includes(unit) && Math.abs(v) >= 10 ? Math.round(v).toLocaleString('en') : v.toLocaleString('en', { maximumFractionDigits: unit === '' ? 0 : 1, minimumFractionDigits: unit === '' ? 0 : 1 }));
const pct = (a: number, b: number) => (b > 0 ? `${a >= b ? '+' : '−'}${Math.abs(((a - b) / b) * 100).toFixed(1)}` : '—');
function stats(metric: HistoryMetric, range: HistoryRange, cur: Series, prev: Series | undefined, labels: string[], unit: string): TrendStat[] {
  const vals = cur.filter((v): v is number => v !== null);
  const at = (v: number) => labels[cur.indexOf(v)];
  const u = unit === '' ? undefined : unit;
  if (metric.chart === 'line') {
    const lo = Math.min(...vals); const hi = Math.max(...vals); const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return [
      { label: 'NOW', value: nf(vals[vals.length - 1], unit), unit: u, sub: range === 'today' ? 'latest reading' : 'today so far' },
      { label: 'LOWEST', value: nf(lo, unit), unit: u, sub: range === 'today' ? `at ${at(lo)}` : at(lo) },
      { label: 'HIGHEST', value: nf(hi, unit), unit: u, sub: range === 'today' ? `at ${at(hi)}` : at(hi) },
      { label: 'AVERAGE', value: nf(avg, unit), unit: u, sub: range === 'today' ? 'since midnight' : range === 'week' ? 'over 7 days' : 'over 30 days' },
    ];
  }
  const total = sum(cur); const max = Math.max(...vals); const unitNote = unit === 'kWh' ? undefined : u;
  const per = range === 'today' ? 'hour' : 'day';
  if (range === 'today') {
    const prevSame = sum((prev ?? []).slice(0, NOW_H));
    return [
      { label: 'SO FAR TODAY', value: nf(total, unit), unit: u, sub: '00:00 – 11:53' },
      { label: 'BUSIEST HOUR', value: nf(max, unit), unit: u, sub: `${HOURS[cur.indexOf(max)]} – ${HOURS[cur.indexOf(max) + 1]}` },
      { label: 'TYPICAL PER HOUR', value: nf(total / vals.length, unit), unit: u, sub: 'average of the hours so far' },
      { label: 'COMPARED WITH YESTERDAY', value: pct(total, prevSame), unit: prevSame > 0 ? '%' : undefined, sub: 'same hours of yesterday' },
    ];
  }
  const full = cur.slice(0, -1); const pfull = (prev ?? []).slice(0, -1);
  return [
    { label: 'TOTAL', value: nf(total, unit), unit: u ?? unitNote, sub: range === 'week' ? 'last 7 days, today so far' : 'last 30 days, today so far' },
    { label: `BUSIEST ${per.toUpperCase()}`, value: nf(max, unit), unit: u, sub: at(max) },
    { label: `TYPICAL PER ${per.toUpperCase()}`, value: nf(sum(full) / full.length, unit), unit: u, sub: 'full days only' },
    { label: `COMPARED WITH LAST ${range === 'week' ? 'WEEK' : 'MONTH'}`, value: pct(sum(full), sum(pfull)), unit: sum(pfull) > 0 ? '%' : undefined, sub: 'same days, full days only' },
  ];
}

/** Trends chart data for one device, one metric, one range. */
export function getTrend(sourceId: string, metric: HistoryMetric, range: HistoryRange): TrendData {
  const trend = build(sourceId, metric, range);
  if (sourceId !== 'wmeter' || range !== 'today') return trend;

  const meter = water.meter;
  return {
    ...trend,
    stats: [
      { label: 'CUMULATIVE', value: meter.cumulativeL, unit: 'L' },
      { label: 'THIS MONTH', value: meter.monthL, unit: 'L' },
      { label: 'TODAY', value: meter.todayL, unit: 'L' },
      { label: 'YESTERDAY', value: meter.yesterdayL, unit: 'L' },
    ],
  };
}

/* ───────── Electricity use tab ───────── */
const cum = (a: Series) => { let t = 0; return a.map(v => (v === null ? null : (t += v, r1(t)))); };
export function getElectricity(range: HistoryRange): ElectricityData {
  const n = range === 'today' ? 24 : range === 'week' ? 7 : 30;
  const backs = Array.from({ length: n }, (_, i) => n - 1 - i);
  const ceb = SPECS.ceb; const ac = SPECS.acs; const car = SPECS.car;
  let cebS: Series; let acS: Series; let carS: Series; let before: Series; let labels: string[];
  if (range === 'today') {
    labels = HOURS; cebS = pad(ceb.today); acS = pad(ac.today); carS = pad(car.today); before = ceb.yday;
  } else {
    labels = backs.map(b => (range === 'week' ? dayLabel(b) : dm(dayAt(b))));
    cebS = backs.map(b => dailyAmount(ceb, 'ceb', b)); acS = backs.map(b => dailyAmount(ac, 'acs', b)); carS = backs.map(b => dailyAmount(car, 'car', b));
    before = backs.map(b => dailyAmount(ceb, 'ceb', b + n));
  }
  const building = cebS.map((v, i) => (v === null ? null : Math.max(0, r1(v - (acS[i] ?? 0) - (carS[i] ?? 0)))));
  const total = sum(cebS); const acT = sum(acS); const carT = sum(carS); const bT = Math.max(0, total - acT - carT);
  const vals = cebS.filter((v): v is number => v !== null); const max = Math.max(...vals); const per = range === 'today' ? 'hour' : 'day';
  const names = { today: ['Today', 'Yesterday'], week: ['This week', 'Last week'], month: ['This month', 'Last month'] }[range];
  const cmpNow = range === 'today' ? total : sum(cebS.slice(0, -1)); const cmpBefore = range === 'today' ? sum(before.slice(0, NOW_H)) : sum(before.slice(0, -1));
  const share = [['Building', bT], ['AC', acT], ['Car charger', carT]].sort((a, b) => (b[1] as number) - (a[1] as number))[0];
  return {
    labels, building, ac: acS, car: carS, runningNow: cum(cebS), runningBefore: cum(before),
    partialLast: true, unit: 'kWh', granularity: range === 'today' ? 'Each hour' : 'Each day',
    periodText: range === 'today' ? 'Tue 1 Dec 2026' : span(n), currentName: names[0], previousName: names[1],
    total, buildingKwh: bT, acKwh: acT, carKwh: carT,
    stats: [
      { label: range === 'today' ? 'USED SO FAR TODAY' : 'USED IN TOTAL', value: nf(total, 'kWh'), unit: 'kWh', sub: range === 'today' ? '00:00 – 11:53' : range === 'week' ? 'last 7 days, today so far' : 'last 30 days, today so far' },
      { label: `BUSIEST ${per.toUpperCase()}`, value: nf(max, 'kWh'), unit: 'kWh', sub: range === 'today' ? `${HOURS[cebS.indexOf(max)]} – ${HOURS[cebS.indexOf(max) + 1]}` : labels[cebS.indexOf(max)] },
      { label: range === 'today' ? 'COMPARED WITH YESTERDAY' : `COMPARED WITH LAST ${range === 'week' ? 'WEEK' : 'MONTH'}`, value: pct(cmpNow, cmpBefore), unit: '%', sub: range === 'today' ? 'same hours of yesterday' : 'same days, full days only' },
      { label: 'BIGGEST USER', value: share[0] as string, sub: `${share[0]} takes ${(((share[1] as number) / total) * 100).toFixed(1)}% of the electricity` },
    ],
  };
}
