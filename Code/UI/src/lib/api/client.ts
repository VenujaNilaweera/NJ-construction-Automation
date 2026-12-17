// Typed HTTP calls to the Python backend (Backend/app). Every path and shape here matches Backend/README.md.
// Return types are the contract in lib/types.ts; the backend's api/schemas.py mirrors them field for field.
import { API_BASE } from '@/lib/config';
import { askLogin, getToken } from '@/lib/session';
import type { DeveloperInfo, DeviceSchedule, TimerDevice, TimerDraft, WaterSchedule, ActivityItem, AlarmItem, AlarmLimits, AlarmLogEntry, AppSettings, ConnectionTest, ElectricityData, EquipmentCommand, HistoryRange, LastCommand, LoginStatus, UserItem, MaintenanceDraft, MaintenanceEvent, PeriodSummary, TrendData, LightItem, MeterReading, SettingsForm, SystemStatus, WaterSnapshot } from '@/lib/types';

/** A failed call. `status` 0 = the backend did not answer. 503 = plant not reachable. 409 = not possible with this data source. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/** A 401 opens the login dialog; after a correct PIN the same action is sent once more. */
async function request<T>(path: string, init?: RequestInit, mayAsk = true): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...init, headers: { 'Content-Type': 'application/json', 'X-Session': getToken(), ...init?.headers } });
  } catch {
    throw new ApiError('Backend not reachable', 0);
  }
  if (res.status === 401 && mayAsk && init?.method && await askLogin()) return request<T>(path, init, false);
  if (!res.ok) {
    // FastAPI puts the reason in { detail }.
    const detail = await res.json().then((b: { detail?: unknown }) => String(b.detail ?? res.statusText), () => res.statusText);
    throw new ApiError(detail, res.status);
  }
  return res.json() as Promise<T>;
}

export const getJson = <T>(path: string) => request<T>(path);
const post = <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) });

/** Every GET path the UI polls, with its reply type. Use these keys with usePoll(). */
export const paths = {
  meters: '/api/energy/meters',
  water: '/api/water/state',
  lights: '/api/lights',
  alarms: '/api/alarms',
  status: '/api/system/status',
  periods: '/api/energy/periods',
  alarmLog: '/api/alarms/log',
  login: '/api/login',
  lastCommands: '/api/system/last-commands',
  waterTimers: '/api/water/schedule',
} as const;
export interface PathTypes {
  '/api/energy/meters': MeterReading[];
  '/api/water/state': WaterSnapshot;
  '/api/water/schedule': WaterSchedule;
  '/api/lights': LightItem[];
  '/api/alarms': AlarmItem[];
  '/api/system/status': SystemStatus;
  '/api/energy/periods': PeriodSummary[];
  '/api/alarms/log': AlarmLogEntry[];
  '/api/login': LoginStatus;
  '/api/system/last-commands': Partial<Record<EquipmentCommand, LastCommand>>;
}

/** Commands. Each returns the updated state so the screen can show the new commanded value at once. */
export const commands = {
  pump: (on: boolean) => post<WaterSnapshot>('/api/water/pump', { on }),
  valve: (open: boolean) => post<WaterSnapshot>('/api/water/valve', { open }),
  light: (id: string, on: boolean) => post<LightItem>(`/api/lights/${encodeURIComponent(id)}`, { on }),
  /** Simulation backend only: raise / clear the pump trip alarm. */
  simulatePumpTrip: (tripped: boolean) => request<{ tripped: boolean }>(`/api/system/simulation/pump-trip?tripped=${tripped}`, { method: 'POST' }),
};

/** Stop the server (admin name and PIN). */
export const shutdownServer = (name: string, pin: string) => post<{ stopping: boolean }>('/api/system/shutdown', { name, pin });

/** Log in and users. */
export const loginApi = {
  login: (name: string, pin: string) => post<{ token: string }>('/api/login', { name, pin }),
  setup: (name: string, pin: string) => post<{ token: string }>('/api/login/setup', { name, pin }),
  logout: () => post<{ ok: boolean }>('/api/login/logout', {}),
  touch: () => post<{ ok: boolean }>('/api/login/touch', {}),
  changePin: (pin: string, newPin: string) => post<{ token: string }>('/api/login/pin', { pin, newPin }),
  users: () => getJson<UserItem[]>('/api/login/users'),
  /** Empty `pin` keeps the present one. */
  saveUser: (user: UserItem, pin: string) => post<{ ok: boolean }>('/api/login/users', { ...user, pin }),
  /** Writes the phones' connection file on this PC; returns where. */
  phoneFile: () => post<{ path: string }>('/api/login/phone-file', {}),
  activity: () => getJson<{ ready: boolean; items: ActivityItem[] }>('/api/login/activity'),
  removeUser: (name: string) => request<{ ok: boolean }>(`/api/login/users/${encodeURIComponent(name)}`, { method: 'DELETE' }),
};

/** Settings page. */
export const settingsApi = {
  load: () => getJson<AppSettings>('/api/settings'),
  save: (form: SettingsForm) => request<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(form) }),
  /** Try the connection without saving. */
  test: (form: SettingsForm) => post<ConnectionTest>('/api/settings/test', form),
  removeKeys: () => request<AppSettings>('/api/settings/keys', { method: 'DELETE' }),
  limits: () => getJson<AlarmLimits>('/api/settings/limits'),
  /** Minutes without use before a login locks; 0 = never. */
  lockTime: () => getJson<{ minutes: number }>('/api/settings/lock'),
  saveLockTime: (minutes: number) => request<{ minutes: number }>('/api/settings/lock', { method: 'PUT', body: JSON.stringify({ minutes }) }),
  saveLimits: (limits: AlarmLimits) => request<AlarmLimits>('/api/settings/limits', { method: 'PUT', body: JSON.stringify(limits) }),
};

/** High-level tools. Every call needs the developer login. */
export const developerApi = {
  info: () => getJson<DeveloperInfo>('/api/developer/info'),
  resetConnection: () => post<{ ok: boolean }>('/api/developer/reset-connection', {}),
  resetWater: () => post<{ days: number }>('/api/developer/reset-water', {}),
  resetLogins: () => post<{ ok: boolean }>('/api/developer/reset-logins', {}),
  restart: () => post<{ restarting: boolean }>('/api/developer/restart', {}),
  testSend: (on: boolean) => post<{ on: boolean }>('/api/developer/test-send', { on }),
};

/** Automatic on/off times of the pump and valve (kept and run by the server). Changing them needs a login with control rights. */
export const timerApi = {
  load: () => getJson<WaterSchedule>('/api/water/schedule'),
  setAuto: (device: TimerDevice, auto: boolean) => request<DeviceSchedule>(`/api/water/schedule/${device}/auto`, { method: 'PUT', body: JSON.stringify({ auto }) }),
  skipToday: (device: TimerDevice, skip: boolean) => request<DeviceSchedule>(`/api/water/schedule/${device}/skip`, { method: 'PUT', body: JSON.stringify({ skip }) }),
  add: (device: TimerDevice, t: TimerDraft) => post<DeviceSchedule>(`/api/water/schedule/${device}/timers`, t),
  change: (device: TimerDevice, id: string, t: TimerDraft) => request<DeviceSchedule>(`/api/water/schedule/${device}/timers/${id}`, { method: 'PUT', body: JSON.stringify(t) }),
  remove: (device: TimerDevice, id: string) => request<DeviceSchedule>(`/api/water/schedule/${device}/timers/${id}`, { method: 'DELETE' }),
};

/** Maintenance schedule (stored in the database). */
export const maintenanceApi = {
  list: () => getJson<MaintenanceEvent[]>('/api/maintenance'),
  add: (draft: MaintenanceDraft) => post<MaintenanceEvent>('/api/maintenance', draft),
  change: (id: string, draft: MaintenanceDraft) => request<MaintenanceEvent>(`/api/maintenance/${id}`, { method: 'PUT', body: JSON.stringify(draft) }),
  done: (id: string) => post<MaintenanceEvent>(`/api/maintenance/${id}/done`, {}),
  remove: (id: string) => request<{ deleted: boolean }>(`/api/maintenance/${id}`, { method: 'DELETE' }),
};

/** History charts (from the recorded readings). */
export const historyApi = {
  trend: (source: string, metric: string, range: HistoryRange) => getJson<TrendData>(`/api/history/trend?source=${source}&metric=${metric}&range=${range}`),
  electricity: (range: HistoryRange) => getJson<ElectricityData>(`/api/history/electricity?range=${range}`),
};

/** Download the Excel report: the app asks where to save it. */
/** detail: also each hour, every minute reading and every water reading (a bigger file). */
export const downloadReport = (source: string, range: HistoryRange, detail = false) => downloadFile(`/api/history/report?source=${source}&range=${range}${detail ? '&detail=true' : ''}`, `nj-${source}-${range}${detail ? '-detailed' : ''}`);
export const downloadActivity = () => downloadFile('/api/login/activity/report', 'nj-activity');

async function downloadFile(path: string, name: string): Promise<void> {
  const response = await fetch(`${API_BASE}${path}`, { headers: { 'X-Session': getToken() } }).catch(() => null);
  if (!response?.ok) throw new ApiError(response ? 'The report could not be made' : 'Backend not reachable', response?.status ?? 0);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await response.blob());
  link.download = `${name}-${new Date().toLocaleDateString('en-CA')}.xlsx`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
