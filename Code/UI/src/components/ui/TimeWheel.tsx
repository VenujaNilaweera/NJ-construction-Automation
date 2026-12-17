'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { isMuted } from '@/lib/sound';

const ROW = 44;        // px per number; must match .wheel-item in globals.css
const SHOWN = 5;       // numbers visible at once

let ctx: AudioContext | undefined;
/** A very soft tick, like the wheel of a phone. Silent while the title-bar mute switch is on. */
function tick() {
  if (isMuted()) return;
  try {
    ctx ??= new AudioContext();
    const osc = ctx.createOscillator(); const gain = ctx.createGain(); const t = ctx.currentTime;
    osc.frequency.setValueAtTime(1800, t); osc.frequency.exponentialRampToValueAtTime(900, t + 0.025);
    gain.gain.setValueAtTime(0.035, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    osc.connect(gain).connect(ctx.destination); osc.start(t); osc.stop(t + 0.035);
  } catch { /* no audio available */ }
}

const pad = (n: number) => String(n).padStart(2, '0');

/** One scrolling column of numbers that snaps to a row. The row in the middle is the value. */
function Wheel({ count, value, onChange, label }: { count: number; value: number; onChange: (v: number) => void; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(value);      // the number that is in the middle right now
  const frame = useRef(0);

  const paint = () => {
    const el = box.current; if (!el) return;
    const pos = el.scrollTop / ROW;
    Array.from(el.children).forEach((c, i) => {
      const d = Math.min(Math.abs(i - pos), SHOWN);
      const item = c as HTMLElement;
      item.style.opacity = String(Math.max(0.18, 1 - d * 0.3));
      item.style.transform = `scale(${1 - Math.min(d, 3) * 0.09}) rotateX(${(i - pos) * -14}deg)`;
      item.dataset.on = d < 0.5 ? '1' : '';
    });
  };
  // Put the wheel on the value at start, and when it is changed from outside.
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    if (Math.round(el.scrollTop / ROW) !== value) el.scrollTop = value * ROW;
    shown.current = value; paint();
  }, [value]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const onScroll = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      paint();
      const el = box.current; if (!el) return;
      const now = Math.min(count - 1, Math.max(0, Math.round(el.scrollTop / ROW)));
      if (now !== shown.current) { shown.current = now; tick(); onChange(now); }
    });
  };
  const go = (v: number) => box.current?.scrollTo({ top: Math.min(count - 1, Math.max(0, v)) * ROW, behavior: 'smooth' });
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : e.key === 'PageUp' ? -5 : e.key === 'PageDown' ? 5 : 0;
    if (step) { e.preventDefault(); go(shown.current + step); }
  };
  return (
    <div ref={box} className="wheel-col" role="spinbutton" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={count - 1} aria-valuenow={value}
      aria-valuetext={pad(value)} onScroll={onScroll} onKeyDown={onKey}>
      {Array.from({ length: count }, (_, i) => <div key={i} className="wheel-item" onClick={() => go(i)}>{pad(i)}</div>)}
    </div>
  );
}

/** A 24-hour time as two wheels: scroll, click a number or use the arrow keys. value and onChange use "HH:MM". */
export function TimeWheel({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [h, m] = value.split(':').map(Number);
  const now = useRef(value);  // the newest time, so two wheels moving at once never undo each other
  now.current = value;
  const set = (hour: number | undefined, minute: number | undefined) => {
    const [ch, cm] = now.current.split(':').map(Number);
    now.current = `${pad(hour ?? ch)}:${pad(minute ?? cm)}`;
    onChange(now.current);
  };
  return (
    <div className="wheel" role="group" aria-label={label}>
      <div className="wheel-band" aria-hidden />
      <Wheel count={24} value={h} label={`${label}, hour`} onChange={v => set(v, undefined)} />
      <b className="wheel-colon" aria-hidden>:</b>
      <Wheel count={60} value={m} label={`${label}, minute`} onChange={v => set(undefined, v)} />
    </div>
  );
}
