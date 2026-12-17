'use client';
// Feeds the shared alarm store (lib/alarmStore.ts) from GET /api/alarms. Mounted once in app/layout.tsx; renders nothing.
//
// Only CHANGES reported by the backend are applied (compared with the backend's previous reply).
import { useEffect, useRef } from 'react';
import { loadAlarmStates, setAlarmActive } from '@/lib/alarmStore';
import { paths } from './client';
import { usePoll } from './usePoll';

export function AlarmFeed() {
  const { data } = usePoll(paths.alarms);
  const last = useRef<Map<string, boolean> | null>(null);

  useEffect(() => {
    if (!data) return;
    if (last.current === null) loadAlarmStates(data);            // first reply: load as-is, no log entries
    else for (const a of data) if (last.current.get(a.id) !== a.active) setAlarmActive(a.id, a.active); // raise / clear + log
    last.current = new Map(data.map(a => [a.id, a.active]));
  }, [data]);

  return null;
}
