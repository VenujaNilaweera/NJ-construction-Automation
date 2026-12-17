'use client';
import { paths } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';
import { PeriodCard } from './PeriodCard';

/** Today / Yesterday / This month, from the database. A dash means nothing was recorded. */
export function LivePeriods() {
  const { data } = usePoll(paths.periods);
  if (!data?.length) return <div className="as" style={{ fontSize: 16 }}>No recorded consumption yet. The database fills while the app is running.</div>;
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 20 }}>{data.map(p => <PeriodCard key={p.title} p={p} />)}</div>;
}
