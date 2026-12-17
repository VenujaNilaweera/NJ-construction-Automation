import { FooterClock } from './FooterClock';
import type { ReactNode } from 'react';
import { TitleBar } from './TitleBar';
import { LiveRailData } from './LiveRailData';
import { ScaleToFit } from './ScaleToFit';
import { PageEntrance } from './PageEntrance';

/** Window frame: title bar + live rail + workspace + status bar. Every screen renders inside this, the content on the scaled 1920×1040 stage, the title bar at real size above it. */
export function AppShell({ page, children }: { page?: string; children: ReactNode }) {
  return (
    <div className="app-frame">
      {/* Title bar is outside the scaled stage: always the normal Windows size, whatever the window size. */}
      <TitleBar page={page} />
      <ScaleToFit>
        <div style={{ height: '100%', width: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bar)' }}>
          <div style={{ flex: 1, display: 'flex', minHeight: 0, background: 'var(--rail)' }}>
            <LiveRailData />
            <PageEntrance>{children}</PageEntrance>
          </div>
          <footer className="bottombar"><span>LOCAL SYSTEM</span><span>NJ Consultants</span><FooterClock /></footer>
        </div>
      </ScaleToFit>
    </div>
  );
}
