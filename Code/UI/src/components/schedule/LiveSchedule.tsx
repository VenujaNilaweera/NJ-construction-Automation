'use client';
import { useEffect, useState } from 'react';
import type { MaintenanceDraft } from '@/lib/types';
import { ApiError, maintenanceApi, paths } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';
import { useLoaded } from '@/lib/api/useLoaded';
import { iso } from '@/lib/dates';
import { Chip, Segmented } from '@/components/ui/primitives';
import { WaterAutomation } from './WaterAutomation';
import { MaintenanceCalendar } from './MaintenanceCalendar';

/** The schedule page: jobs from the database, and every button saves there. */
const TABS = ['Maintenance', 'Water automation'] as const;
export function LiveSchedule() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Maintenance');
  useEffect(() => { if (window.location.hash === '#water') setTab('Water automation'); }, []); // the Water screen links here
  const { data, error, reload } = useLoaded('maintenance', maintenanceApi.list);
  const water = usePoll(paths.waterTimers).data;
  const [problem, setProblem] = useState<string>();
  // The date is read in the browser: the pages are built ahead of time.
  const [today, setToday] = useState<string>();
  useEffect(() => {
    const update = () => setToday(iso(new Date()));
    update();
    const timer = window.setInterval(update, 60000); // the app may stay open past midnight
    return () => window.clearInterval(timer);
  }, []);

  const run = (job: Promise<unknown>) => {
    setProblem(undefined);
    job.then(reload, (e: unknown) => setProblem(e instanceof ApiError ? e.message : String(e)));
  };
  const message = problem ?? error;
  if (!today) return null;
  return (
    <>
      <div style={{ display: 'flex', marginBottom: 16 }}><Segmented items={TABS} value={tab} onChange={setTab} /></div>
      {tab === 'Water automation' ? <div key="water" className="tab-in"><WaterAutomation /></div> : (
      <div key="jobs" className="tab-in" style={{ display: 'contents' }}>
      {message && <div role="status" style={{ marginBottom: 14 }}><Chip tone="bad">{message}</Chip></div>}
      <MaintenanceCalendar events={data ?? []} today={today} water={water} onOpenWater={() => setTab('Water automation')}
        onSave={(d: MaintenanceDraft, id) => run(id ? maintenanceApi.change(id, d) : maintenanceApi.add(d))}
        onDone={id => run(maintenanceApi.done(id))}
        onDelete={id => run(maintenanceApi.remove(id))} />
      </div>)}
    </>
  );
}
