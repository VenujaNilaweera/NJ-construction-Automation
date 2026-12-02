import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppShell } from './AppShell';
import { Icon, type IconName } from '@/components/ui/Icon';
import { ReportButton } from '@/components/ui/primitives';
import { SIMULATION } from '@/lib/config';

export type ToneName = 'energy' | 'water' | 'alarm' | 'sched' | 'hist' | 'light' | 'settings';
/** Standard inner screen: back link, icon tile, title/subtitle, "sample values" pill (simulation only), optional Report button. */
export function Screen({ page, title, subtitle, icon, tone, report, children }:
  { page: string; title: string; subtitle: string; icon: IconName; tone: ToneName; report?: { href: string; label?: string }; children: ReactNode }) {
  return (
    <AppShell page={page}>
      <main className={`workspace tone-${tone}`}>
        <Link className="back" href="/" aria-label="Back to Main Menu"><Icon name="back" size={22} />Main Menu</Link>
        <div className="sh">
          <div className="sh-tile"><Icon name={icon} size={26} /></div>
          <div><h1>{title}</h1><div className="sub">{subtitle}</div></div>
          <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 16 }}>
            {report && <ReportButton href={report.href}>{report.label ?? 'Report'}</ReportButton>}
            {SIMULATION && <div className="pill" role="status"><i />Sample values · Not live</div>}
          </span>
        </div>
        <div className="screen">{children}</div>
      </main>
    </AppShell>
  );
}
