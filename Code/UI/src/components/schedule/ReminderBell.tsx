'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { MaintenanceEvent } from '@/lib/types';
import { maintenanceApi } from '@/lib/api/client';
import { useLoaded } from '@/lib/api/useLoaded';
import { playReminderChime } from '@/lib/sound';
import { Icon } from '@/components/ui/Icon';

const LEAD_MS: Record<string, number> = { '1 hour before': 3600e3, '1 day before': 86400e3, '1 week before': 7 * 86400e3 };
const HEARD = 'nj-reminded';

/** Jobs to remind about now: inside their reminder time, or overdue. */
const dueNow = (jobs: MaintenanceEvent[], now: number) => jobs.filter(j => {
  if (j.done) return false;
  if (j.overdue) return true;
  const lead = LEAD_MS[j.remind ?? ''];
  return lead !== undefined && now >= new Date(`${j.date}T${j.start}`).getTime() - lead;
});
const when = (j: MaintenanceEvent) => `${new Date(`${j.date}T00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · ${j.start}`;

/**
 * The maintenance reminder button, under the alarm badge. It has its own soft chime, played once for each new reminder
 * (alarms keep repeating theirs). Mounted once in app/layout.tsx.
 */
export function ReminderBell() {
  const { data, reload } = useLoaded('reminders', maintenanceApi.list, 30000);
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string>();
  const due = dueNow(data ?? [], Date.now());
  const keys = due.map(j => `${j.id}:${j.date}`).join(',');

  useEffect(() => {
    if (!keys) return;
    const heard: string[] = JSON.parse(window.localStorage.getItem(HEARD) ?? '[]');
    const fresh = keys.split(',').filter(k => !heard.includes(k));
    if (!fresh.length) return;
    playReminderChime();
    window.localStorage.setItem(HEARD, JSON.stringify([...heard, ...fresh].slice(-200)));
  }, [keys]);

  if (!due.length) return null;
  const done = (id: string) => { setProblem(undefined); maintenanceApi.done(id).then(reload, (e: Error) => setProblem(e.message)); };
  return (
    <aside className="remind" aria-label="Maintenance reminders">
      <button type="button" className="remind-dock" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={`${due.length} maintenance reminders`}>
        <Icon name="bell" size={16} /><strong>{due.length}</strong>
      </button>
      {open && (
        <section className="remind-panel">
          <header><b>Maintenance reminders</b><button type="button" onClick={() => setOpen(false)} aria-label="Close"><Icon name="x" size={16} /></button></header>
          <div className="remind-list">
            {due.map(j => (
              <div key={j.id} className="remind-item">
                <div><b>{j.title}</b><small className={j.overdue ? 'late' : undefined}>{when(j)}{j.overdue && ' · overdue'}</small></div>
                <button type="button" className="tdb" onClick={() => done(j.id)}>Done</button>
              </div>
            ))}
          </div>
          {problem && <small className="late">{problem}</small>}
          <Link className="remind-all" href="/schedule/" onClick={() => setOpen(false)}>Open the schedule</Link>
        </section>
      )}
    </aside>
  );
}
