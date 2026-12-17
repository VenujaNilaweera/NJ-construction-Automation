// The devices of the History screen and what can be charted for each. The numbers come from the backend.
import type { HistoryMetric, HistorySource } from './types';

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
  { id: 'wmeter', group: 'UTILITY', icon: 'gauge', name: 'Water Meter', latest: '—', metrics: [M.volume] },
  { id: 'ceb', group: 'ENERGY', icon: 'zap', name: 'Mains power (CEB)', latest: '—', metrics: meter('Electricity used') },
  { id: 'solar', group: 'ENERGY', icon: 'sun', name: 'Solar', latest: '—', metrics: meter('Electricity made') },
  { id: 'gen', group: 'ENERGY', icon: 'plug', name: 'Generator', latest: '—', metrics: meter('Electricity made') },
  { id: 'acs', group: 'ENERGY', icon: 'wind', name: 'AC', latest: '—', metrics: meter('Electricity used') },
  { id: 'car', group: 'ENERGY', icon: 'car', name: 'Car Charger', latest: '—', metrics: meter('Electricity used') },
  { id: 'total', group: 'ENERGY', icon: 'bars', name: 'Total electricity used', latest: '—', metrics: [M.energy('Electricity used')] },
];

