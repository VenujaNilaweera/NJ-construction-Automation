import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppShell } from './AppShell';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ReportButton } from '@/components/ui/primitives';
import { DataPill } from './DataPill';

export type ToneName = 'energy' | 'water' | 'alarm' | 'sched' | 'hist' | 'light' | 'settings';
/** Standard inner screen: back link, icon tile, title/subtitle, data label, optional Report button.
 *  `plain`: no live plant values on this screen, so no data label. */
export function Screen({ page, title, subtitle, icon, tone, report, plain, children }:
  { page: string; title: string; subtitle: string; icon: IconName; tone: ToneName; report?: { href: string; label?: string }; plain?: boolean; children: ReactNode }) {
  return (
    <AppShell page={page}>
      <main className={`workspace page-area tone-${tone}`}>
        <Link className="back" href="/" aria-label="Back to Main Menu"><Icon name="back" size={22} />Main Menu</Link>
        <div className="sh">
          <div className="sh-tile"><Icon name={icon} size={26} /></div>
          <div><h1>{title}</h1><div className="sub">{subtitle}</div></div>
          <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 16 }}>
            {report && <ReportButton href={report.href}>{report.label ?? 'Report'}</ReportButton>}
            {!plain && <DataPill />}
          </span>
        </div>
        <div className="screen">{children}</div>
      </main>
    </AppShell>
  );
}
