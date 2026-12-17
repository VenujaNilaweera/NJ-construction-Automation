'use client';
// Alarm playback and the title-bar mute switch.
import { useSyncExternalStore } from 'react';

const KEY = 'nj-muted';
let muted = false; let loaded = false; let alarmAudio: HTMLAudioElement | null = null;
const subs = new Set<() => void>();

export function isMuted() {
  if (!loaded && typeof window !== 'undefined') { loaded = true; try { muted = localStorage.getItem(KEY) === '1'; } catch { /* storage unavailable */ } }
  return muted;
}
export function setMuted(value: boolean) {
  muted = value; loaded = true;
  if (muted) alarmAudio?.pause();
  try { localStorage.setItem(KEY, value ? '1' : '0'); } catch { /* storage unavailable */ }
  subs.forEach(f => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** [muted, setMuted] — safe for server render (starts unmuted, corrects on the client). */
export const useMuted = () => [useSyncExternalStore(subscribe, isMuted, () => false), setMuted] as const;

let reminderAudio: HTMLAudioElement | null = null;
/** Soft three-note bell for maintenance reminders. The mute switch silences it too. */
export function playReminderChime() {
  if (typeof window === 'undefined' || isMuted()) return;
  reminderAudio ??= new Audio('/alarms/reminder.wav');
  reminderAudio.currentTime = 0;
  void reminderAudio.play().catch(() => { /* Audio unavailable or blocked by the browser. */ });
}

/** Play the bundled two-tone alarm while sound is enabled. */
export function playAlarmChime() {
  if (typeof window === 'undefined' || isMuted()) return;
  alarmAudio ??= new Audio('/alarms/alarm-trip.wav');
  alarmAudio.currentTime = 0;
  void alarmAudio.play().catch(() => { /* Audio unavailable or blocked by the browser. */ });
}
