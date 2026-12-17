'use client';
import type { MeterReading } from '@/lib/types';
import { paths } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';
import { BackendNotice } from '@/components/shell/BackendNotice';
import { MeterCard } from './MeterCard';

const DASH = '—';
const blank = (id: string, name: string, kind: MeterReading['kind']): MeterReading => ({ id, name, kind, kw: DASH, v: DASH, a: DASH, hz: DASH, pf: DASH, kva: DASH, kwh: DASH });
/** The cards to draw until the first reply. */
const EMPTY = [blank('ceb', 'CEB', 'ceb'), blank('gen', 'Generator', 'generator'), blank('ac', 'AC', 'ac'), blank('solar', 'Solar', 'solar'), blank('car', 'Car Charger', 'car')];

/** The five meter cards, from GET /api/energy/meters. */
export function LiveMeters() {
  const { data, error } = usePoll(paths.meters);
  return (
    <>
      <BackendNotice error={error} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,minmax(0,1fr))', gap: 16 }}>{(data ?? EMPTY).map(m => <MeterCard key={m.id} m={m} />)}</div>
    </>
  );
}
