// Sample data only (matches the design boards). Replace with API/WebSocket hooks in Claude Code.
import type { AlarmItem, AlarmLogEntry, MaintenanceEvent, MeterReading, PeriodSummary, RailGroup, TemperatureAlarm, WaterSnapshot, LightItem, ShadeItem, LightAutomation, Connectivity } from './types';

export const rail: RailGroup[] = [
  { title: 'ELECTRICITY', rows: [['CEB today','80.4 kWh'],['Voltage','230.3 V'],['Current','23.0 A'],['Power','10.0 kW'],['Generator','0.0 kWh'],['AC','23.8 kWh'],['Solar','0.0 kWh'],['Car charger','0.0 kWh']].map(([label,value])=>({label,value})) },
  { title: 'WATER METER', rows: [{ label: 'Main today', value: '500 L' }] },
  { title: 'TEMPERATURE', rows: [{ label: 'Server room', value: '26.0 °C' }] },
  { title: 'WATER EQUIPMENT', rows: [{ label: 'Water pump', value: 'Off' }, { label: 'Garden valve', value: 'Closed' }] },
];

export const meters: MeterReading[] = [
  { id:'ceb', name:'CEB', kind:'ceb', kw:'8.7', v:'420.3', a:'20.1', hz:'50.1', pf:'-1.0', kva:'8.9', kwh:'362,787.0' },
  { id:'gen', name:'Generator', kind:'generator', kw:'-0.0', v:'397.9', a:'0.0', hz:'52.5', pf:'1.0', kva:'0.0', kwh:'28,866.4' },
  { id:'ac', name:'AC', kind:'ac', kw:'2.9', v:'419.1', a:'6.0', hz:'50.1', pf:'1.0', kva:'—', kwh:'96,634.8' },
  { id:'solar', name:'Solar', kind:'solar', kw:'-7.7', v:'418.6', a:'10.6', hz:'50.1', pf:'1.0', kva:'—', kwh:'115,217.0' },
  { id:'car', name:'Car charger', kind:'charger', kw:'0.0', v:'233.7', a:'0.0', hz:'50.1', pf:'0.0', kva:'—', kwh:'6,926.9' },
];
const rows = (a: [string, 'ceb'|'generator'|'ac'|'solar'|'charger', string, string][]) => a.map(([name,kind,kwh,pct]) => ({ name, kind, kwh, pct }));
export const periods: PeriodSummary[] = [
  { title:'Today', note:'From beginning of day', total:'90.0', rows: rows([['CEB','ceb','90.0','100.0'],['Generator','generator','0.0','0.0'],['AC','ac','23.0','25.6'],['Solar','solar','59.3','65.9'],['Charger','charger','17.3','19.3']]) },
  { title:'Yesterday', note:'Full day', total:'49.1', rows: rows([['CEB','ceb','49.1','100.0'],['Generator','generator','0.0','0.0'],['AC','ac','1.0','2.1'],['Solar','solar','72.1','146.8'],['Charger','charger','0.9','1.8']]) },
  { title:'This month', note:'Month to date', total:'3,173.6', rows: rows([['CEB','ceb','3,171.0','99.9'],['Generator','generator','2.6','0.1'],['AC','ac','819.1','25.8'],['Solar','solar','1,953.7','61.6'],['Charger','charger','327.5','10.3']]) },
];

export const water: WaterSnapshot = {
  tank: { levelM: 1.0, capacityM: 1.2, label: 'High level' }, sump: { label: 'High level', ok: true },
  pump: { running: false, tripAlarm: true, commandOn: false, scheduleEnabled: true },
  valve: { open: false, commandOpen: false, scheduleEnabled: true },
  meter: { cumulativeL: '465,800.0', monthL: '4,000.0', todayL: '600.0', yesterdayL: '100.0' },
};

export const alarms: AlarmItem[] = [
  { id:'sump', kind:'sump', name:'Water Sump Low Level Alarm', source:'Water sump · low level', active:false },
  { id:'tank', kind:'tank', name:'Overhead Tank Low Level Alarm', source:'Overhead tank · low level', active:false },
  { id:'pump', kind:'pump', name:'Water Pump Trip Alarm', source:'Water pump · motor trip', active:true },
  { id:'solar', kind:'solar', name:'Solar Failure Alarm', source:'Solar inverter · failure', active:false },
  { id:'temp', kind:'temp', name:'Server Room Temperature Alarm', source:'Server room · temperature', active:true },
];
export const alarmLog: AlarmLogEntry[] = [
  { id:'0', name:'Water Pump Trip', state:'Alarm', when:'Today · 11:20' },
  { id:'1', name:'Server Room Temperature', state:'Alarm', when:'Today · 10:42' },
  { id:'2', name:'Overhead Tank Low Level', state:'Normal', when:'Today · 07:15' },
  { id:'3', name:'Water Pump Trip', state:'Normal', when:'Yesterday · 18:05' },
  { id:'4', name:'Solar Failure', state:'Normal', when:'Yesterday · 06:31' },
  { id:'5', name:'Water Sump Low Level', state:'Normal', when:'Mon · 21:48' },
];
export const temperature: TemperatureAlarm = { readingC: 26.0, highC: 27.0, lowC: 25.0, active: true };

export const TODAY = '2026-12-01';
export const maintenance: MaintenanceEvent[] = [
  { id:'m1', equipment:'filter', title:'Filter Maintenance', date:'2026-11-30', start:'10:00', overdue:true },
  { id:'m2', equipment:'lift', title:'Lift Maintenance', place:'Lift lobby', date:'2026-12-03', start:'09:00', end:'10:30', repeat:'Monthly' },
  { id:'m3', equipment:'filter', title:'Filter Maintenance', date:'2026-12-07', start:'10:00', end:'11:00', repeat:'Every 2 weeks' },
  { id:'m4', equipment:'gen', title:'Generator Maintenance', place:'Generator room', date:'2026-12-10', start:'08:30', end:'10:30', repeat:'Monthly' },
  { id:'m5', equipment:'panel', title:'Panel Maintenance', place:'Main panel', date:'2026-12-10', start:'14:00', end:'15:00', repeat:'Every 3 months' },
  { id:'m6', equipment:'ac', title:'AC Maintenance', date:'2026-12-15', start:'09:00', end:'11:00' },
  { id:'m7', equipment:'filter', title:'Filter Maintenance', date:'2026-12-21', start:'10:00' },
  { id:'m8', equipment:'gen', title:'Generator Maintenance', date:'2026-12-24', start:'08:30' },
  { id:'m9', equipment:'lift', title:'Lift Maintenance', date:'2026-12-28', start:'09:00' },
  { id:'m10', equipment:'panel', title:'Panel Maintenance', date:'2026-12-29', start:'14:00' },
  { id:'m11', equipment:'ac', title:'AC Maintenance', date:'2026-12-29', start:'11:00' },
  { id:'m12', equipment:'filter', title:'Filter Maintenance', date:'2026-12-29', start:'15:00' },
];

/** Hourly kWh (00:00 → now). The last value is the current, partial hour. */
export const hourlyCeb = [2.5,2.2,2.1,2.0,2.2,2.7,4.2,6.1,7.6,8.1,7.7,7.5];
export const hourlyAc = [0.5,0.4,0.4,0.4,0.4,0.6,1.0,2.4,3.4,3.9,3.7,3.4];
export const weekTotals = [158.2,164.7,161.3,118.6,109.4,168.3,80.4];
export const weekLabels = ['Wed','Thu','Fri','Sat','Sun','Mon','Tue'];

export const indoorLights: LightItem[] = [
  { id:'in-living', name:'Living room', on:true, level:100 }, { id:'in-dining', name:'Dining', on:true, level:80 },
  { id:'in-kitchen', name:'Kitchen', on:true, level:100 }, { id:'in-hall', name:'Hallway', on:true, level:60 },
  { id:'in-bed1', name:'Bedroom 1', on:false, level:100 }, { id:'in-bed2', name:'Bedroom 2', on:false, level:100 },
  { id:'in-bath', name:'Bathroom', on:true, level:100 }, { id:'in-stairs', name:'Staircase', on:false, level:100 },
];
export const outdoorLights: LightItem[] = [
  { id:'out-porch', name:'Porch light', on:true, level:100 }, { id:'out-garden', name:'Garden lights', on:false, level:100 },
  { id:'out-gate', name:'Gate light', on:true, level:100 }, { id:'out-drive', name:'Driveway', on:false, level:100 },
  { id:'out-wall', name:'Boundary wall', on:false, level:100 }, { id:'out-car', name:'Car porch', on:true, level:100 },
];
export const shades: ShadeItem[] = [
  { id:'sh-living', name:'Living room', position:100 }, { id:'sh-dining', name:'Dining', position:60 },
  { id:'sh-bed1', name:'Bedroom 1', position:0 }, { id:'sh-bed2', name:'Bedroom 2', position:0 }, { id:'sh-balcony', name:'Balcony door', position:100 },
];
export const outdoorAutomation: LightAutomation = { duskToDawn: true, onAt: '18:30', offAt: '05:30' };

/** Lighting entities shown on the Lights & Shades page (individual lamps will be added later). */
export const lightGroups: LightItem[] = [
  { id: 'indoor', name: 'Indoor lighting', on: true, level: 100 },
  { id: 'outdoor', name: 'Outdoor lighting', on: false, level: 100 },
];

/** Connectivity strip on the landing page: HMI PC → Cloud → PLC (sample: PLC offline, to show the red state). */
export const connectivity: Connectivity = {
  nodes: [
    { id: 'pc', kind: 'pc', name: 'This PC', detail: 'HMI running', status: 'online' },
    { id: 'cloud', kind: 'cloud', name: 'Cloud', detail: 'Cloud reachable', status: 'online' },
    { id: 'plc', kind: 'plc', name: 'LOGO! PLC', detail: 'Comms lost', status: 'offline' },
  ],
  links: [
    { from: 'pc', to: 'cloud', status: 'online', latencyMs: 24 },
    { from: 'cloud', to: 'plc', status: 'offline', latencyMs: null },
  ],
};
