'use client';
import { Icon } from '@/components/ui/Icon';
import { useTheme } from './ThemeProvider';

/** Custom frameless-window title bar. Window buttons call the Electron preload bridge when present. */
export function TitleBar({ page }: { page?: string }) {
  const { theme, toggle } = useTheme();
  return (
    <header className="titlebar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingLeft: 14 }}>
        <div style={{ width: 24, height: 24, borderRadius: 7, background: '#A6CE39', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#101316' }}><Icon name="zap" size={14} /></div>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--bar-txt)' }}>NJ Automation</span>
        <span style={{ fontSize: 13, color: 'var(--bar-mut)' }}>/</span>
        <span style={{ fontSize: 13, color: 'var(--bar-mut)' }}>Building Management System</span>
        {page && <><span style={{ fontSize: 13, color: 'var(--bar-mut)' }}>/</span><span style={{ fontSize: 13, fontWeight: 600, color: 'var(--bar-txt)' }}>{page}</span></>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
        <button className="theme" onClick={toggle} aria-label="Switch theme"><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={15} />{theme === 'dark' ? 'Light' : 'Dark'}</button>
        <button className="wc" aria-label="Minimize" onClick={() => window.njDesktop?.minimize()}><Icon name="min" size={14} /></button>
        <button className="wc" aria-label="Maximize" onClick={() => window.njDesktop?.toggleMaximize()}><Icon name="max" size={13} /></button>
        <button className="wc x" aria-label="Close" onClick={() => window.njDesktop?.close()}><Icon name="x" size={15} /></button>
      </div>
    </header>
  );
}
