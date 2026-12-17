import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';
import type { ToneName } from './Screen';

/** Main-menu tile. If `href` is omitted the module is shown but not yet linked (e.g. Lights & Shades). */
export function MenuCard({ icon, tone, title, desc, href, badge, alert }: { icon: IconName; tone: ToneName; title: string; desc: string; href?: string; badge?: ReactNode; alert?: boolean }) {
  const body = (
    <div className={`menu-card tone-${tone}${alert ? ' alert' : ''}`}>
      <div className="menu-tile"><Icon name={icon} size={36} /></div>
      <div style={{ flex: 1 }}><div className="menu-ttl">{title}</div><div className="menu-dsc">{desc}</div></div>
      {badge}<span className="menu-chev"><Icon name="right" size={28} /></span>
    </div>
  );
  return href ? <Link href={href} style={{ display: 'contents' }}>{body}</Link> : body;
}
