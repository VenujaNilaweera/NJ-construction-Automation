import type { ReactNode } from 'react';
import { TitleBar } from './TitleBar';
import { LiveRail } from './LiveRail';
import { rail } from '@/lib/mock';

/** Window frame: title bar + live rail + workspace + status bar. Every screen renders inside this. */
export function AppShell({ page, children }: { page?: string; children: ReactNode }) {
  return (
    <div style={{ height: '100vh', width: '100vw', display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg)' }}>
      <TitleBar page={page} />
      <div style={{ flex: 1, display: 'flex', minHeight: 0, background: 'var(--rail)' }}>
        <LiveRail groups={rail} />
        {children}
      </div>
      <footer className="bottombar"><span>LOCAL SYSTEM &nbsp;•&nbsp; Design preview &nbsp;•&nbsp; Connection status pending</span><span>NJ Automation / Wireframe</span></footer>
    </div>
  );
}
