'use client';
// Which set of equipment drawings this PC shows. Per PC, kept like the theme; changed in Settings > Appearance.
//   classic   public/equipment, public/alarms                    steel-shaded, WinCC style
//   cartoon   public/equipment-cartoon, public/alarms-cartoon    the earlier coloured drawings (same file names, same animated parts)
import { useSyncExternalStore } from 'react';

export type EquipmentStyle = 'classic' | 'cartoon';
const KEY = 'nj-equipment-style';
let style: EquipmentStyle = 'classic';
let loaded = false;
const subs = new Set<() => void>();

export function getEquipmentStyle(): EquipmentStyle {
  if (!loaded && typeof window !== 'undefined') {
    loaded = true;
    try { if (window.localStorage.getItem(KEY) === 'cartoon') style = 'cartoon'; } catch { /* storage unavailable: classic */ }
  }
  return style;
}
export function setEquipmentStyle(next: EquipmentStyle) {
  style = next; loaded = true;
  try { window.localStorage.setItem(KEY, next); } catch { /* storage unavailable */ }
  subs.forEach(f => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** [style, setStyle]. Safe for server render: starts as classic, corrects on the client. */
export const useEquipmentStyle = () => [useSyncExternalStore(subscribe, getEquipmentStyle, () => 'classic' as EquipmentStyle), setEquipmentStyle] as const;

/** The file to load for a drawing: "/equipment/water-pump.svg" or "/alarms/water-pump-trip.svg", in the chosen style. */
export const drawing = (path: string, s: EquipmentStyle) =>
  s === 'cartoon' ? path.replace(/^\/(equipment|alarms)\//, '/$1-cartoon/') : path;
