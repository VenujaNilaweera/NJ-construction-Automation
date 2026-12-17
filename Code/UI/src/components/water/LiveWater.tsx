'use client';
import { useState } from 'react';
import type { WaterSnapshot } from '@/lib/types';
import { ApiError, commands, paths } from '@/lib/api/client';
import { setPolled, usePoll } from '@/lib/api/usePoll';
import { BackendNotice } from '@/components/shell/BackendNotice';
import { PumpCard, SumpCard, TankCard, ValveCard, WaterMeterCard } from './WaterCards';

/** Water screen body: GET /api/water/state, and the pump / valve toggles post commands. */
export function LiveWater() {
  const { data: w, error } = usePoll(paths.water);
  const [cmdError, setCmdError] = useState<ApiError>();

  // Send a command; the reply already holds the new commanded value, so put it on screen without waiting for the next poll.
  const send = (call: () => Promise<WaterSnapshot>) => {
    setCmdError(undefined);
    call().then(s => setPolled(paths.water, s), (e: unknown) => setCmdError(e instanceof ApiError ? e : new ApiError(String(e), 0)));
  };

  return (
    <>
      <BackendNotice error={cmdError ?? error} />
      {w ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gridTemplateRows: '1fr 1fr', gap: 20, flex: 1, minHeight: 0 }}>
          <TankCard tank={w.tank} /><PumpCard pump={w.pump} onCommand={on => send(() => commands.pump(on))} /><ValveCard valve={w.valve} onCommand={open => send(() => commands.valve(open))} />
          <SumpCard label={w.sump.label} ok={w.sump.ok} fill={w.sump.fill} /><WaterMeterCard meter={w.meter} />
        </div>
      ) : (
        <div style={{ color: 'var(--mut)', fontSize: 16 }}>Waiting for the backend…</div>
      )}
    </>
  );
}
