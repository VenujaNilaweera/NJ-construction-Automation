'use client';
import type { Connectivity, SystemStatus } from '@/lib/types';
import { paths } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';
import { ConnectivityStrip } from './ConnectivityStrip';

/**
 * The path to the PLC, from GET /api/system/status. It follows the connection chosen in Settings:
 *   AWS cloud    This PC -> Cloud -> PLC
 *   Direct PLC   This PC -> PLC   (no cloud: the path shows how long one read of the PLC took)
 *
 *   This PC  green while the backend answers.
 *   Cloud    green while AWS answers; the path shows the round trip in ms.
 *   PLC      green while its values are current; the path shows how old they are (read time when AWS is not used).
 */
function fromStatus(status: SystemStatus | undefined, backendUp: boolean): Connectivity {
  const aws = status?.source === 'aws';
  const cloud = backendUp && status?.cloudOnline ? 'online' : 'offline';
  const plc = backendUp && status?.plcOnline ? 'online' : 'offline';
  if (status?.source === 'plc') {
    return {
      nodes: [
        { id: 'pc', kind: 'pc', name: 'This PC', detail: backendUp ? 'Backend running' : 'Backend not running', status: backendUp ? 'online' : 'offline' },
        { id: 'plc', kind: 'plc', name: 'PLC (direct)', detail: status.problem ?? 'Connected', status: plc },
      ],
      links: [{ from: 'pc', to: 'plc', status: plc, latencyMs: status.latencyMs }],
    };
  }
  return {
    nodes: [
      { id: 'pc', kind: 'pc', name: 'This PC', detail: backendUp ? 'Backend running' : 'Backend not running', status: backendUp ? 'online' : 'offline' },
      { id: 'cloud', kind: 'cloud', name: 'AWS cloud', detail: aws ? status?.problem ?? 'Connected' : 'Not used by this data source', status: cloud },
      { id: 'plc', kind: 'plc', name: status?.source === 'simulation' ? 'PLC (simulated)' : 'PLC', detail: status?.problem ?? 'Connected', status: plc },
    ],
    links: [
      { from: 'pc', to: 'cloud', status: cloud, latencyMs: status?.latencyMs ?? null },
      { from: 'cloud', to: 'plc', status: plc, latencyMs: status?.latencyMs ?? null, label: aws ? `${status?.dataAgeS ?? 0} s ago` : undefined },
    ],
  };
}

export function LiveConnectivity() {
  const { data, error } = usePoll(paths.status);
  return <ConnectivityStrip data={fromStatus(data, !!data && !error)} />;
}
