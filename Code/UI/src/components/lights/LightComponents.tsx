'use client';
import { useEffect, useRef } from 'react';
import { playBulbPop } from '@/lib/motion';
import type { LightAutomation, LightItem, ShadeCommand, ShadeItem } from '@/lib/types';
import { Card, Chip, Toggle } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';

/**
 * One light as a rounded tile: bulb, name, state. Click sends a command.
 * The bulb and the big label follow CONFIRMED feedback (`light.on`). While a command is in flight
 * (`commanded` differs from `on`) the tile shows an amber "Turning on / off…" and ignores further clicks.
 */
export function LightTile({ light, onToggle, onLabel }: { light: LightItem; onToggle?: (id: string) => void; onLabel?: string }) {
  const bulb = useRef<HTMLSpanElement>(null);
  const seen = useRef(light.on);
  const pending = light.commanded !== undefined && light.commanded !== light.on;
  // Pop the bulb only when feedback confirms a change, never on the click itself.
  useEffect(() => {
    if (seen.current !== light.on) { seen.current = light.on; if (bulb.current) playBulbPop(bulb.current, light.on); }
  }, [light.on]);
  const state = pending ? (light.commanded ? 'Turning on…' : 'Turning off…') : light.on ? (onLabel ?? `${light.level}%`) : 'Off';
  return (
    <button type="button" className="lx-tile" aria-pressed={light.on} aria-busy={pending} data-pending={pending || undefined}
      aria-label={`${light.name} ${light.on ? 'on' : 'off'}${pending ? ', command sent, waiting for confirmation' : ''}`}
      disabled={pending || light.readOnly} onClick={() => onToggle?.(light.id)}>
      <span className="lx-bulb" ref={bulb}><Icon name="bulb" size={44} strokeWidth={1.8} /></span>
      <span className="lx-text"><b>{light.name}</b><i>{state}</i></span>
    </button>
  );
}

/** A titled card holding a grid of light tiles (indoor / outdoor). `aside` is an optional panel on the right. */
export function LightGroupCard({ title, lights, onToggle, onAllOff, aside, columns, style }:
  { title: string; lights: LightItem[]; onToggle?: (id: string) => void; onAllOff?: () => void; aside?: React.ReactNode; columns: number; style?: React.CSSProperties }) {
  const on = lights.filter(l => l.on).length;
  return (
    <Card title={title} style={style} right={
      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Chip tone="good">{on} on</Chip><span className="chip dim"><i />{lights.length - on} off</span>
        <button type="button" className="lx-btn" onClick={onAllOff}>All off</button>
      </span>}>
      <div className={aside ? 'lx-split' : undefined} style={aside ? { ['--lx-cols' as string]: columns } : undefined}>
        <div className="lx-grid" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
          {lights.map(l => <LightTile key={l.id} light={l} onToggle={onToggle} />)}
        </div>
        {aside}
      </div>
    </Card>
  );
}

/** Dusk-to-dawn switch with on/off times for the outdoor lights. */
export function AutomationPanel({ value, onChange }: { value: LightAutomation; onChange?: (v: LightAutomation) => void }) {
  const set = (p: Partial<LightAutomation>) => onChange?.({ ...value, ...p });
  return (
    <div className="lx-auto">
      <div className="kk">AUTOMATION</div>
      <div className="lx-auto-row"><span className="an" style={{ fontSize: 17 }}>Dusk to dawn</span><Toggle checked={value.duskToDawn} label="Dusk to dawn" onChange={v => set({ duskToDawn: v })} /></div>
      <div className="lx-times">
        <label><span className="kk">TURN ON</span><input className="fld" type="text" inputMode="numeric" pattern="[0-2][0-9]:[0-5][0-9]" maxLength={5} placeholder="HH:MM" value={value.onAt} onChange={e => set({ onAt: e.target.value })} /></label>
        <label><span className="kk">TURN OFF</span><input className="fld" type="text" inputMode="numeric" pattern="[0-2][0-9]:[0-5][0-9]" maxLength={5} placeholder="HH:MM" value={value.offAt} onChange={e => set({ offAt: e.target.value })} /></label>
      </div>
    </div>
  );
}

const label = (p: number) => (p === 100 ? 'Open' : p === 0 ? 'Closed' : `Open ${p}%`);
/** One shade: name, position bar, Open / Stop / Close. */
export function ShadeTile({ shade, onCommand }: { shade: ShadeItem; onCommand?: (id: string, c: ShadeCommand) => void }) {
  // Bar and label follow the confirmed `position`; a differing `target` means a command is still in flight.
  const pending = shade.target !== undefined && shade.target !== shade.position;
  const moving = pending ? (shade.target! > shade.position ? 'Opening…' : 'Closing…') : null;
  const btn = (c: ShadeCommand, icon: 'up' | 'max' | 'down', text: string) =>
    <button type="button" className="lx-sbtn" disabled={pending && c !== 'stop'} aria-label={`${text} ${shade.name}`} onClick={() => onCommand?.(shade.id, c)}><Icon name={icon} size={icon === 'max' ? 16 : 20} />{text}</button>;
  return (
    <div className="lx-shade" data-pending={pending || undefined} aria-busy={pending}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span className="lx-shade-ic"><Icon name="blinds" size={26} /></span>
        <div style={{ minWidth: 0 }}><b className="lx-shade-name">{shade.name}</b><div className="lx-shade-state" data-pending={pending || undefined}>{moving ?? label(shade.position)}</div></div>
      </div>
      <div className="lx-bar" role="progressbar" aria-valuenow={shade.position} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${shade.position}%` }} /></div>
      <div className="lx-sgrid">{btn('open', 'up', 'Open')}{btn('stop', 'max', 'Stop')}{btn('close', 'down', 'Close')}</div>
    </div>
  );
}

export function ShadeGroupCard({ shades, onCommand, onCloseAll, style }: { shades: ShadeItem[]; onCommand?: (id: string, c: ShadeCommand) => void; onCloseAll?: () => void; style?: React.CSSProperties }) {
  const open = shades.filter(s => s.position === 100).length;
  return (
    <Card title="SHADES" style={style} right={
      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Chip tone="info">{open} open</Chip><span className="chip dim"><i />{shades.length - open} partly / closed</span>
        <button type="button" className="lx-btn" onClick={onCloseAll}>Close all</button>
      </span>}>
      <div className="lx-shades">{shades.map(s => <ShadeTile key={s.id} shade={s} onCommand={onCommand} />)}</div>
    </Card>
  );
}
