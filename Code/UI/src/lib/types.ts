// Domain types. The FastAPI backend should return these shapes (or map to them in a thin adapter).
export type MeterKind = 'ceb' | 'generator' | 'ac' | 'solar' | 'car';
export interface MeterReading { id: string; name: string; kind: MeterKind; kw: string; v: string; a: string; hz: string; pf: string; kva: string; kwh: string; /** the PLC cannot reach this meter */ lost?: boolean }
export interface PeriodRow { name: string; kind: MeterKind; kwh: string; pct: string }
export interface PeriodSummary { title: string; note: string; total: string; rows: PeriodRow[] }
export interface RailGroup { title: string; rows: { label: string; value: string }[] }

export type Level = 'High level' | 'Low level' | string;
/** levelM null = not measured (the label then says why). */
export interface TankState { levelM: number | null; capacityM: number; label: Level }
export interface PumpState { running: boolean; tripAlarm: boolean; /** null = not known: the running state is feedback, not a command */ commandOn: boolean | null; scheduleEnabled: boolean; /** "on tomorrow 06:00"; null = nothing planned */ scheduleNext?: string | null; /** the Auto switch of the timers */ scheduleAuto?: boolean; /** how many times are set */ scheduleCount?: number }
export interface ValveState { open: boolean; commandOpen: boolean | null; scheduleEnabled: boolean; scheduleNext?: string | null; /** the Auto switch of the timers */ scheduleAuto?: boolean; /** how many times are set */ scheduleCount?: number }
export interface WaterMeterState { cumulativeL: string; monthL: string; todayL: string; yesterdayL: string }
export interface WaterSnapshot { tank: TankState; sump: { label: Level; ok: boolean | null; /** 0 = empty, 1 = full, null = not measured */ fill: number | null }; pump: PumpState; valve: ValveState; meter: WaterMeterState }

export type AlarmKind = 'sump' | 'tank' | 'pump' | 'solar' | 'temp';
/** Every alarm follows the equipment feed: it raises and clears when the PLC input changes (motor contactor, inverter voltage, level, temperature). No manual reset. */
export interface AlarmItem { id: string; kind: AlarmKind; name: string; source: string; active: boolean }
export interface AlarmLogEntry { id: string; name: string; state: 'Alarm' | 'Normal'; when: string }

export type EquipmentId = 'lift' | 'gen' | 'ac' | 'filter' | 'panel';
export interface MaintenanceEvent { id: string; equipment: EquipmentId; title: string; place?: string; date: string /* YYYY-MM-DD */; start: string; end?: string; repeat?: string; remind?: string; notes?: string; overdue?: boolean; done?: boolean }
/** `user`: logged in now. `lastUser`: also set when the login timed out. */
export interface LoginStatus { setupNeeded: boolean; damaged: boolean; user: string | null; lastUser: string | null; admin: boolean; /** the developer login: opens the connection setup and the resets */ developer: boolean; see: Area[]; control: ControlItem[]; /** a water alarm is on: stopping needs no login */ alarm: boolean }
/** What an admin ticks for each person. */
export type Area = 'energy' | 'water' | 'lights' | 'history' | 'schedule';
export type ControlItem = 'pump' | 'valve' | 'lights';
export interface UserItem { name: string; admin: boolean; see: Area[]; control: ControlItem[] }
export type EquipmentCommand = 'pump' | 'valve' | 'light_indoor' | 'light_outdoor';
/** One line of the activity log. */
export interface ActivityItem { id: number; when: string; kind: string; action: string; who: string; authorizedBy: string; device: string }
/** Who switched something last. `alarm`: without PIN, because of an alarm. `at`: unix seconds. */
export interface LastCommand { user: string; device: string; on: boolean; alarm: boolean; at: number }
/** What the maintenance dialog sends. */
export interface MaintenanceDraft { date: string; equipment: EquipmentId; task: string; start: string; end: string; repeat: string; remind: string; notes: string }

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

export type HistoryRange = 'now' | 'today' | 'week' | 'month';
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
  labels: string[]; building: (number | null)[]; ac: (number | null)[];
  runningNow: (number | null)[]; runningBefore: (number | null)[];
  partialLast: boolean; unit: string; granularity: string; periodText: string; currentName: string; previousName: string;
  total: number; buildingKwh: number; acKwh: number; stats: TrendStat[];
}

/** Lights & shades */
export interface LightItem {
  id: string; name: string;
  /** CONFIRMED state from equipment feedback. The only value the bulb is drawn from. */
  on: boolean;
  /** State last requested by an operator. While it differs from `on` the tile shows "Turning on/off…". Omit when there is no command in flight. */
  commanded?: boolean;
  /** brightness 0-100, shown while on */ level: number;
  /** Shows the state only: it cannot be switched from here with this data source. */
  readOnly?: boolean;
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
export interface ConnLink { from: string; to: string; status: LinkStatus; latencyMs: number | null; /** shown instead of the ms, e.g. '3 s ago' */ label?: string }
export interface Connectivity { nodes: ConnNode[]; links: ConnLink[] }

/** Where the backend gets the plant values from. */
export type DataSource = 'aws' | 'plc' | 'simulation';
export interface SystemStatus {
  /** developer test: commands are sent although the PLC is offline */
  testSend?: boolean;
  source: DataSource;
  /** AWS answered the last read (always false for the other sources). */
  cloudOnline: boolean;
  /** The plant values are current. */
  plcOnline: boolean;
  latencyMs: number | null; dataAgeS: number | null;
  /** What is wrong, in words for the operator; null when all is well. */
  problem: string | null;
}

/** Settings page. The secret key is never sent back by the backend: only a masked key ID shows that keys are saved. */
export type AwsSignIn = 'certificate' | 'access_key';
interface SharedSettings { source: DataSource; thingName: string; signIn: AwsSignIn; endpoint: string; certificateFolder: string; region: string }
export interface AppSettings extends SharedSettings { savedKeyId: string | null }
/** Empty key fields keep the saved keys. */
export interface SettingsForm extends SharedSettings { accessKeyId: string; secretAccessKey: string }
/** Below these the low-level alarms raise. */
export interface AlarmLimits { tankMinM: number; sumpMinPct: number }
export interface ConnectionTest { ok: boolean; message: string }

/** One automatic on/off time of the pump or valve. days: 0 = Monday ... 6 = Sunday. */
export interface WaterTimer { id: string; start: string; end: string; days: number[]; on: boolean }
export interface TimerDraft { start: string; end: string; days: number[]; on: boolean }
export type TimerDevice = 'pump' | 'valve';
export interface DeviceSchedule { auto: boolean; skipToday: boolean; timers: WaterTimer[]; /** "on tomorrow 06:00" */ next: string | null; runningNow: boolean }
export type WaterSchedule = Record<TimerDevice, DeviceSchedule>;

/** Developer tools: read-only facts about the server. */
export interface DeveloperInfo { dataFolder: string; backendFolder: string; source: string; thingName: string; recording: boolean; users: number; loginFileDamaged: boolean; python: string; system: string; plantReading: string }
