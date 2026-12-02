'use client';
import { Icon } from '@/components/ui/Icon';
import { useTheme } from './ThemeProvider';
import { useMuted } from '@/lib/sound';

/** Custom frameless-window title bar. Window buttons call the Electron preload bridge when present. */
export function TitleBar({ page }: { page?: string }) {
  const { theme, toggle } = useTheme(); const [muted, setMuted] = useMuted();
  return (
    <header className="titlebar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 10 }}>
        <img src="/connectivity/this-pc.svg" alt="DIMO BMS" width={32} height={32} style={{ flexShrink: 0 }} />
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--bar-txt)' }}>NJ Consultants</span>
        <span style={{ fontSize: 12, color: 'var(--bar-mut)' }}>/</span>
        <span style={{ fontSize: 12, color: 'var(--bar-mut)' }}>Building Management System</span>
        {page && <><span style={{ fontSize: 12, color: 'var(--bar-mut)' }}>/</span><span style={{ fontSize: 12, fontWeight: 600, color: 'var(--bar-txt)' }}>{page}</span></>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
        <button className="mute" onClick={() => setMuted(!muted)} aria-pressed={muted} aria-label={muted ? 'Unmute alarm sound' : 'Mute alarm sound'} title={muted ? 'Alarm sound is off. Click to turn on' : 'Alarm sound is on. Click to mute'}><Icon name={muted ? 'mute' : 'sound'} size={14} /></button>
        <button className="theme" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); toggle({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); }} aria-label="Switch theme"><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={13} />{theme === 'dark' ? 'Light' : 'Dark'}</button>
        <button className="wc" aria-label="Minimize" onClick={() => window.njDesktop?.minimize()}><Icon name="min" size={12} /></button>
        <button className="wc" aria-label="Maximize" onClick={() => window.njDesktop?.toggleMaximize()}><Icon name="max" size={11} /></button>
        <button className="wc x" aria-label="Close" onClick={() => window.njDesktop?.close()}><Icon name="x" size={13} /></button>
      </div>
    </header>
  );
}
