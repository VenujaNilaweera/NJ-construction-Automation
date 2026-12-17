'use client';
import { useState } from 'react';
import { Card } from '@/components/ui/primitives';
import { ApiError, commands, paths } from '@/lib/api/client';
import { setPolled, usePoll } from '@/lib/api/usePoll';
import { BackendNotice } from '@/components/shell/BackendNotice';
import { useMayControl } from '@/components/login/useRights';
import { LastCommandNote } from '@/components/login/LastCommandNote';
import { LightTile } from './LightComponents';

/**
 * Lights & Shades screen body. One "Lights" card holds two entities (indoor lighting, outdoor lighting);
 * the shades card is an empty placeholder until requirements are confirmed.
 * GET /api/lights; a click posts the command and `on` comes from the PLC output (confirmed state).
 */
export function LightsView() {
  const { data, error } = usePoll(paths.lights);
  const may = useMayControl('lights');
  const [cmdError, setCmdError] = useState<ApiError>();
  const toggle = (id: string) => {
    const current = data?.find(l => l.id === id);
    if (!current) return;
    setCmdError(undefined);
    commands.light(id, !(current.commanded ?? current.on)).then(
      item => setPolled(paths.lights, (data ?? []).map(l => (l.id === id ? item : l))),
      (e: unknown) => setCmdError(e instanceof ApiError ? e : new ApiError(String(e), 0)),
    );
  };
  return (
    <div className="lx-page" style={{ flexDirection: 'row', gap: 24 }}>
      <Card title="LIGHTS" style={{ flex: 1 }}>
        <BackendNotice error={cmdError ?? error} />
        <div className="lx-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
          {(data ?? []).map(l => <div key={l.id} className="light-cell"><LightTile light={may ? l : { ...l, readOnly: true }} onToggle={toggle} onLabel="On" /><LastCommandNote id={l.id === 'indoor' ? 'light_indoor' : 'light_outdoor'} /></div>)}
        </div>
      </Card>
      <Card title="SHADES" style={{ flex: 1 }}>
        <div style={{ color: 'var(--text-dim, var(--muted))', fontSize: 14 }}>Shade equipment list pending. Awaiting the installed equipment inventory and approved interface.</div>
      </Card>
    </div>
  );
}
