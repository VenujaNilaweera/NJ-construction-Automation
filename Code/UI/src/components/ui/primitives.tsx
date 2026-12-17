'use client';
import Link from 'next/link';
import { useLayoutEffect, useRef, type ReactNode, type CSSProperties } from 'react';
import { Icon, type IconName } from './Icon';

export function Card({ title, right, children, className = '', style }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={`wcard ${className}`} style={style}>
      {title !== undefined && <div className="wh"><span className="wt">{title}</span>{right}</div>}
      {children}
    </div>
  );
}
export type Tone = 'good' | 'warn' | 'info' | 'bad';
/** `fixed`: equal-width status chip (Alarm / Normal …) so chips and the icons beside them line up in lists. */
export const Chip = ({ tone, children, fixed }: { tone: Tone; children: ReactNode; fixed?: boolean }) => <span className={`chip ${tone}${fixed ? ' chip-fixed' : ''}`}><i />{children}</span>;

/** `pending`: a command is in flight. The switch shows the commanded position in amber and ignores clicks until feedback arrives. */
/** `disabled`: the switch cannot be used right now (e.g. interlocked by a trip). */
export function Toggle({ checked, onChange, label, pending, disabled }: { checked: boolean; onChange?: (v: boolean) => void; label: string; pending?: boolean; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-busy={pending} data-pending={pending || undefined} disabled={pending || disabled} aria-label={label} className="tg" onClick={() => onChange?.(!checked)} />;
}
/** A labelled tick box ("Compare with last week"). */
export function Check({ checked, onChange, label }: { checked: boolean; onChange?: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} className="cbx" onClick={() => onChange?.(!checked)}>
      <span className="cbx-box"><Icon name="check" size={16} strokeWidth={3} /></span>{label}
    </button>
  );
}
export function Segmented<T extends string>({ items, value, onChange }: { items: readonly T[]; value: T; onChange?: (v: T) => void }) {
  const box = useRef<HTMLDivElement>(null);
  // The highlight glides to the chosen item.
  useLayoutEffect(() => {
    const el = box.current;
    const place = () => {
      const chosen = el?.querySelector<HTMLElement>('.sel');
      if (!el || !chosen) return;
      el.style.setProperty('--x', `${chosen.offsetLeft}px`);
      el.style.setProperty('--w', `${chosen.offsetWidth}px`);
    };
    place();
    if (!el) return;
    const size = new ResizeObserver(place); // text gets its final width when the font has loaded
    size.observe(el);
    return () => size.disconnect();
  }, [value, items.length]);
  return <div className="seg2 glide" role="tablist" ref={box}>{items.map(i => <button key={i} role="tab" aria-selected={i === value} className={i === value ? 'sel' : ''} onClick={() => onChange?.(i)}>{i}</button>)}</div>;
}
export function RouteTabs({ items, active }: { items: { label: string; href: string; icon: IconName }[]; active: string }) {
  return <div className="seg2">{items.map(t => <Link key={t.href} href={t.href} className={t.href === active ? 'sel' : ''}><Icon name={t.icon} size={18} />{t.label}</Link>)}</div>;
}
export function ActionButton({ icon, children, href, onClick, trailing, className = '' }: { icon?: IconName; children: ReactNode; href?: string; onClick?: () => void; trailing?: ReactNode; className?: string }) {
  const inner = <><span>{icon && <Icon name={icon} size={18} />}{children}</span>{trailing}</>;
  const cls = `sbtn ${className}`.trim();
  return href ? <Link className={cls} href={href}>{inner}</Link> : <button type="button" className={cls} onClick={onClick}>{inner}</button>;
}
export function ReportButton({ icon = 'file', children, href, onClick, style, disabled }: { icon?: IconName; children: ReactNode; href?: string; onClick?: () => void; style?: CSSProperties; disabled?: boolean }) {
  const inner = <><Icon name={icon} />{children}</>;
  return href ? <Link className="report" href={href} style={style}>{inner}</Link> : <button type="button" className="report" style={style} disabled={disabled} onClick={onClick}>{inner}</button>;
}
export const IconButton = ({ icon, label, size, onClick }: { icon: IconName; label: string; size?: 'sm'; onClick?: () => void }) =>
  <button type="button" className={`ib ${size ?? ''}`} aria-label={label} title={label} onClick={onClick}><Icon name={icon} size={size ? 18 : 20} /></button>;
export const StatTile = ({ label, value, unit, sub }: { label: string; value: string | number; unit?: string; sub?: string }) =>
  <div className="stt"><div className="kk">{label}</div><div className="sv">{value}{unit && <i>{unit}</i>}</div>{sub && <div className="as">{sub}</div>}</div>;
export const KV = ({ label, children }: { label: string; children: ReactNode }) => <div className="line"><span>{label}</span>{children}</div>;
