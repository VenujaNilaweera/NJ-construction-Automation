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
export interface AlarmItem { id: string; kind: AlarmKind; name: string; source: string; active: boolean }
export interface AlarmLogEntry { id: string; name: string; state: 'Alarm' | 'Normal'; when: string }
export interface TemperatureAlarm { readingC: number; highC: number; lowC: number; active: boolean }

export type EquipmentId = 'lift' | 'gen' | 'ac' | 'filter' | 'panel';
export interface MaintenanceEvent { id: string; equipment: EquipmentId; title: string; place?: string; date: string /* YYYY-MM-DD */; start: string; end?: string; repeat?: string; overdue?: boolean; done?: boolean }

export interface HistorySource { id: string; group: 'WATER' | 'ROOM' | 'ENERGY'; icon: string; name: string; latest: string }
