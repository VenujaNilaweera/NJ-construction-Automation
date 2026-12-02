'use client';
// SAMPLE alarm state shared by every screen (Alarms page, toast, main-menu chip, pump card), so a change shows up everywhere at once.
//
// INTEGRATION (backend): feed this store from the alarm WebSocket/API. `setAlarmActive(id, active)` is the one entry point:
//   - the PLC (LOGO!) reports a fault   -> setAlarmActive(id, true)   (toast, sound, red cards, counts appear)
//   - the PLC reports it is healthy     -> setAlarmActive(id, false)  (all of those clear by themselves: no operator action)
// There is no manual reset: the pump trip comes from the motor contactor input and the inverter failure from the inverter
// voltage, so both raise and clear by themselves. `acknowledge` only silences (toast and sound), it never clears.
import { useSyncExternalStore } from 'react';
import type { AlarmItem, AlarmLogEntry } from './types';
import { alarmLog as seedLog, alarms as seedItems } from './mock';

interface AlarmState { items: AlarmItem[]; acknowledged: string[]; log: AlarmLogEntry[] }
let state: AlarmState = { items: seedItems, acknowledged: [], log: seedLog };
const subs = new Set<() => void>();
const set = (next: AlarmState) => { state = next; subs.forEach(f => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const getState = () => state;
export const useAlarms = () => useSyncExternalStore(subscribe, getState, getState);

const stamp = () => { const d = new Date(); return { t: d.getTime(), when: `Today · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }; };

export const acknowledge = (id: string) => { if (!state.acknowledged.includes(id)) set({ ...state, acknowledged: [...state.acknowledged, id] }); };

/** The confirmed alarm state from the equipment feed. Raising adds a log entry and re-arms the toast and sound; clearing removes the red everywhere. */
export function setAlarmActive(id: string, active: boolean) {
  const item = state.items.find(i => i.id === id);
  if (!item || item.active === active) return;
  const { t, when } = stamp();
  set({
    items: state.items.map(i => (i.id === id ? { ...i, active } : i)),
    acknowledged: state.acknowledged.filter(a => a !== id),
    log: [{ id: `${active ? 'raise' : 'clear'}-${id}-${t}`, name: item.name.replace(/ Alarm$/, ''), state: active ? 'Alarm' : 'Normal', when }, ...state.log],
  });
}
