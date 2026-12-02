'use client';
import { useEffect, useRef, useState } from 'react';
import type { LightItem } from '@/lib/types';
import { Card } from '@/components/ui/primitives';
import { SIMULATION } from '@/lib/config';
import { LightTile } from './LightComponents';

/**
 * Lights & Shades screen body. One "Lights" card holds two entities (indoor lighting, outdoor lighting);
 * the shades card is an empty placeholder until requirements are confirmed.
 * INTEGRATION: replace the useState seed with API data and send the change from the handler.
 */
/** Simulated time for the equipment to confirm a command (test only). */
const FEEDBACK_MS = 1800;

export function LightsView({ groups }: { groups: LightItem[] }) {
  const [items, setItems] = useState(groups);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  // TEST SIMULATION: the command is recorded at once, the confirmed state follows after FEEDBACK_MS.
  // INTEGRATION: send the command to the API here and drop the timer; `on` then arrives from equipment feedback.
  const toggle = (id: string) => {
    const target = !items.find(l => l.id === id)!.on;
    setItems(a => a.map(l => (l.id === id ? { ...l, commanded: target } : l)));
    timers.current.push(window.setTimeout(() => setItems(a => a.map(l => (l.id === id ? { ...l, on: target } : l))), FEEDBACK_MS));
  };
  return (
    <div className="lx-page" style={{ flexDirection: 'row', gap: 24 }}>
      <Card title="LIGHTS" style={{ flex: 1 }} right={SIMULATION ? <span className="chip warn"><i />Test · feedback simulated</span> : undefined}>
        <div className="lx-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
          {items.map(l => <LightTile key={l.id} light={l} onToggle={toggle} onLabel="On" />)}
        </div>
      </Card>
      <Card title="SHADES" style={{ flex: 1 }}>
        <div style={{ color: 'var(--text-dim, var(--muted))', fontSize: 14 }}>Shade equipment list pending. Awaiting the installed equipment inventory and approved interface.</div>
      </Card>
    </div>
  );
}
