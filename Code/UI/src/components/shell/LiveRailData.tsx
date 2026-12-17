'use client';
import type { RailGroup } from '@/lib/types';
import { paths } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';
import { useDataState } from './DataPill';
import { LiveRail } from './LiveRail';

const DASH = '—';
/** '415.0' + 'V' -> '415.0 V'; no value yet -> '—' (never a unit on its own). */
const withUnit = (v: string | undefined, unit: string) => (!v || v === DASH ? DASH : `${v} ${unit}`);

/**
 * Feeds the left "Live status" rail: values from the PLC, today's totals from the database.
 * "—" means there is no value (not wired, or nothing recorded).
 */
export function LiveRailData() {
  const state = useDataState();
  const periods = usePoll(paths.periods).data;
  const status = usePoll(paths.status);
  const metersNow = usePoll(paths.meters).data;
  const waterNow = usePoll(paths.water).data;

  // Old values are not shown as current ones: everything goes to "—" when the plant is offline.
  const current = !status.error && !!status.data?.plcOnline;
  const meters = current ? metersNow : undefined;
  const water = current ? waterNow : undefined;
  const ceb = meters?.find(m => m.id === 'ceb');
  const cebToday = periods?.[0]?.rows.find(r => r.kind === 'ceb')?.kwh;
  const kw = (id: string) => withUnit(meters?.find(m => m.id === id)?.kw, 'kW');
  const pump = water?.pump;
  const valve = water?.valve;
  const groups: RailGroup[] = [
    { title: 'ELECTRICITY', rows: [
      { label: 'CEB today', value: withUnit(cebToday, 'kWh') },
      { label: 'Voltage', value: withUnit(ceb?.v, 'V') },
      { label: 'Current', value: withUnit(ceb?.a, 'A') },
      { label: 'Power', value: withUnit(ceb?.kw, 'kW') },
      { label: 'Generator', value: kw('gen') },
      { label: 'AC', value: kw('ac') },
      { label: 'Solar', value: kw('solar') },
      { label: 'Car charger', value: kw('car') },
    ] },
    { title: 'WATER METER', rows: [{ label: 'Main today', value: withUnit(water?.meter.todayL, 'L') }] },
    { title: 'TEMPERATURE', rows: [{ label: 'Server room', value: DASH }] },
    { title: 'WATER EQUIPMENT', rows: [
      // Confirmed states only (feedback / output), never the command.
      { label: 'Water pump', value: !pump ? DASH : pump.tripAlarm ? 'Tripped' : pump.running ? 'On' : 'Off' },
      { label: 'Garden valve', value: !valve ? DASH : valve.open ? 'Open' : 'Closed' },
    ] },
  ];
  return <LiveRail groups={groups} note={state === 'live' ? undefined : state === 'simulation' ? 'SIMULATION' : 'NO LIVE DATA'} />;
}
