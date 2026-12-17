'use client';
import { paths } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';
import { Chip } from '@/components/ui/primitives';

export type DataState = 'live' | 'simulation' | 'offline';

/** Are real plant values on screen now? */
export function useDataState(): DataState {
  const { data, error } = usePoll(paths.status);
  if (error || !data?.plcOnline) return 'offline';
  return data.source === 'simulation' ? 'simulation' : 'live';
}

/** Screen header label. */
export function DataPill() {
  const state = useDataState();
  const testing = !!usePoll(paths.status).data?.testSend;
  if (testing) return <div className="pill" role="status"><i />Test: sending while PLC is offline</div>;
  if (state === 'live') return <Chip tone="good">Live</Chip>;
  return <div className="pill" role="status"><i />{state === 'simulation' ? 'Simulation · Not real values' : 'No live data'}</div>;
}
