// Domain types. The FastAPI backend should return these shapes (or map to them in a thin adapter).
export type MeterKind = 'ceb' | 'generator' | 'ac' | 'solar' | 'charger';
export interface MeterReading { id: string; name: string; kind: MeterKind; kw: string; v: string; a: string; hz: string; pf: string; kva: string; kwh: string }
export interface PeriodRow { name: string; kind: MeterKind; kwh: string; pct: string }
export interface PeriodSummary { title: string; note: string; total: string; rows: PeriodRow[] }
export interface RailGroup { title: string; rows: { label: string; value: string }[] }

export type Level = 'High level' | 'Low level' | string;
export interface TankState { levelM: number; capacityM: number; label: Level }
export interface PumpState { running: boolean; tripAlarm: boolean; commandOn: boolean; scheduleEnabled: boolean }
export interface ValveState { open: boolean; commandOpen: boolean; scheduleEnabled: boolean }
export interface WaterMeterState { cumulativeL: string; monthL: string; todayL: string; yesterdayL: string }
export interface WaterSnapshot { tank: TankState; sump: { label: Level; ok: boolean }; pump: PumpState; valve: ValveState; meter: WaterMeterState }

export type AlarmKind = 'sump' | 'tank' | 'pump' | 'solar' | 'temp';
/** Every alarm follows the equipment feed: it raises and clears when the PLC input changes (motor contactor, inverter voltage, level, temperature). No manual reset. */
export interface AlarmItem { id: string; kind: AlarmKind; name: string; source: string; active: boolean }
export interface AlarmLogEntry { id: string; name: string; state: 'Alarm' | 'Normal'; when: string }
export interface TemperatureAlarm { readingC: number; highC: number; lowC: number; active: boolean }

export type EquipmentId = 'lift' | 'gen' | 'ac' | 'filter' | 'panel';
export interface MaintenanceEvent { id: string; equipment: EquipmentId; title: string; place?: string; date: string /* YYYY-MM-DD */; start: string; end?: string; repeat?: string; overdue?: boolean; done?: boolean }

/** One thing that can be charted for a device. Only metrics that make sense for that device are listed. */
export interface HistoryMetric {
  id: string; label: string; unit: string;
  /** bars = an amount per hour/day (used, litres, minutes); line = a reading that goes up and down (kW, V, °C, level) */
  chart: 'bars' | 'line';
  /** Amounts can be compared with the previous week / month as paired bars. Readings cannot. */
  comparable: boolean;
  /** One plain-language line under the tabs. */
  hint: string;
  /** Alarm limit drawn on a line chart. */
  limit?: { value: number; label: string };
}
export interface HistorySource { id: string; group: 'UTILITY' | 'ENERGY'; icon: string; name: string; latest: string; metrics: HistoryMetric[] }

export type HistoryRange = 'today' | 'week' | 'month';
export interface TrendStat { label: string; value: string; unit?: string; sub?: string }
/** What the Trends chart needs. A `null` value means "no data" (not yet happened, or the meter was offline): never drawn as zero. */
export interface TrendData {
  labels: string[]; previousLabels: string[];
  current: (number | null)[]; previous?: (number | null)[];
  /** The last bar is still filling (current hour / today). */
  partialLast: boolean;
  unit: string; granularity: string;
  periodText: string; previousText: string; currentName: string; previousName: string;
  stats: TrendStat[];
}
/** Electricity-use tab: building load split, with the previous period for the running total. */
export interface ElectricityData {
  labels: string[]; building: (number | null)[]; ac: (number | null)[]; car: (number | null)[];
  runningNow: (number | null)[]; runningBefore: (number | null)[];
  partialLast: boolean; unit: string; granularity: string; periodText: string; currentName: string; previousName: string;
  total: number; buildingKwh: number; acKwh: number; carKwh: number; stats: TrendStat[];
}

/** Lights & shades */
export interface LightItem {
  id: string; name: string;
  /** CONFIRMED state from equipment feedback. The only value the bulb is drawn from. */
  on: boolean;
  /** State last requested by an operator. While it differs from `on` the tile shows "Turning on/off…". Omit when there is no command in flight. */
  commanded?: boolean;
  /** brightness 0-100, shown while on */ level: number;
}
export interface ShadeItem {
  id: string; name: string;
  /** CONFIRMED position from feedback: 0 = closed, 100 = fully open. The bar and label are drawn from this only. */
  position: number;
  /** Position last requested. While it differs from `position` the tile shows "Opening…" / "Closing…". Omit when idle. */
  target?: number;
}
export type ShadeCommand = 'open' | 'stop' | 'close';
export interface LightAutomation { duskToDawn: boolean; onAt: string; offAt: string }

/** Connectivity (landing page): the on-prem chain HMI PC → local server → PLC. Status comes from backend heartbeats. */
export type LinkStatus = 'online' | 'offline';
export type ConnNodeKind = 'pc' | 'cloud' | 'server' | 'plc';
export interface ConnNode { id: string; kind: ConnNodeKind; name: string; detail: string; status: LinkStatus }
/** Link between two neighbouring nodes. latencyMs is the last round trip; null when there is no reply. */
export interface ConnLink { from: string; to: string; status: LinkStatus; latencyMs: number | null }
export interface Connectivity { nodes: ConnNode[]; links: ConnLink[] }
