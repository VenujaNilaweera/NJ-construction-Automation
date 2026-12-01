'use client';
import { Icon } from '@/components/ui/Icon';
import { useTheme } from './ThemeProvider';

/** Custom frameless-window title bar. Window buttons call the Electron preload bridge when present. */
export function TitleBar({ page }: { page?: string }) {
  const { theme, toggle } = useTheme();
  return (
    <header className="titlebar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 10 }}>
        <div style={{ width: 20, height: 20, borderRadius: 6, background: '#A6CE39', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#101316' }}><Icon name="zap" size={12} /></div>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--bar-txt)' }}>NJ Automation</span>
        <span style={{ fontSize: 12, color: 'var(--bar-mut)' }}>/</span>
        <span style={{ fontSize: 12, color: 'var(--bar-mut)' }}>Building Management System</span>
        {page && <><span style={{ fontSize: 12, color: 'var(--bar-mut)' }}>/</span><span style={{ fontSize: 12, fontWeight: 600, color: 'var(--bar-txt)' }}>{page}</span></>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
        <button className="theme" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); toggle({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); }} aria-label="Switch theme"><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={13} />{theme === 'dark' ? 'Light' : 'Dark'}</button>
        <button className="wc" aria-label="Minimize" onClick={() => window.njDesktop?.minimize()}><Icon name="min" size={12} /></button>
        <button className="wc" aria-label="Maximize" onClick={() => window.njDesktop?.toggleMaximize()}><Icon name="max" size={11} /></button>
        <button className="wc x" aria-label="Close" onClick={() => window.njDesktop?.close()}><Icon name="x" size={13} /></button>
      </div>
    </header>
  );
}
