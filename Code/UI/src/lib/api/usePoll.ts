'use client';
// usePoll(path): live data from the backend, refreshed every POLL_MS.
//
// One shared poller per path: if five components ask for /api/alarms, the backend still gets ONE request per second.
// Polling starts when the first component mounts and stops when the last one unmounts.
// Later this can switch to the WebSocket (/ws/live) without changing any component: only this file changes.
import { useCallback, useSyncExternalStore } from 'react';
import { POLL_MS } from '@/lib/config';
import { ApiError, getJson, type PathTypes } from './client';

type Path = keyof PathTypes;
export interface PollState<T> {
  /** Last good reply; undefined until the first one arrives. Kept while the backend is unreachable. */
  data?: T;
  /** Why the last call failed; undefined when the last call succeeded. */
  error?: ApiError;
}

interface Entry { state: PollState<unknown>; subs: Set<() => void>; timer?: number; inFlight: boolean }
const entries = new Map<Path, Entry>();
/** These come from the database and change slowly. */
const SLOW_MS: Partial<Record<Path, number>> = { '/api/energy/periods': 15000, '/api/alarms/log': 5000 };
const EMPTY: PollState<unknown> = {};

const entry = (path: Path): Entry => {
  let e = entries.get(path);
  if (!e) { e = { state: EMPTY, subs: new Set(), inFlight: false }; entries.set(path, e); }
  return e;
};
const publish = (path: Path, state: PollState<unknown>) => { const e = entry(path); e.state = state; e.subs.forEach(f => f()); };

export async function refresh(path: Path) {
  const e = entry(path);
  if (e.inFlight) return; // a slow reply: skip this tick rather than pile up requests
  e.inFlight = true;
  try { publish(path, { data: await getJson(path) }); }
  catch (err) {
    const error = err instanceof ApiError ? err : new ApiError(String(err), 0);
    // Not allowed (any more): forget the values, so the next person on this PC does not see them.
    publish(path, { data: error.status === 401 || error.status === 403 ? undefined : e.state.data, error });
  }
  finally { e.inFlight = false; }
}

function subscribe(path: Path, onChange: () => void) {
  const e = entry(path);
  e.subs.add(onChange);
  if (e.subs.size === 1) { void refresh(path); e.timer = window.setInterval(() => void refresh(path), SLOW_MS[path] ?? POLL_MS); }
  return () => {
    e.subs.delete(onChange);
    if (e.subs.size === 0) window.clearInterval(e.timer);
  };
}

export function usePoll<P extends Path>(path: P, enabled = true): PollState<PathTypes[P]> {
  // The same function every render: a new one would unsubscribe and subscribe again, which restarts the
  // poller and sends a request on every screen update (hundreds a second).
  const watch = useCallback((cb: () => void) => (enabled ? subscribe(path, cb) : () => {}), [path, enabled]);
  return useSyncExternalStore(
    watch,
    () => entry(path).state as PollState<PathTypes[P]>,
    () => EMPTY as PollState<PathTypes[P]>,
  );
}

/** Put a reply into the cache straight away (e.g. the state returned by a command), so the screen updates before the next poll. */
export function setPolled<P extends Path>(path: P, data: PathTypes[P]) { publish(path, { data }); }
