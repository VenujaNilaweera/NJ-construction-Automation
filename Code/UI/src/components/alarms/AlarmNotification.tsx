'use client';

import { NotificationCard } from '@/components/ui/NotificationCard';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { drawing, useEquipmentStyle } from '@/lib/equipmentStyle';
import { playAlarmChime } from '@/lib/sound';
import { useDataState } from '@/components/shell/DataPill';
import { ArrowRight, Check, TriangleAlert } from 'lucide-react';
import type { AlarmItem, AlarmKind } from '@/lib/types';
import { acknowledge, useAlarms } from '@/lib/alarmStore';


const iconFile: Record<AlarmKind, string> = {
  sump: 'water-sump-low-level', tank: 'overhead-tank-low-level',
  pump: 'water-pump-trip', solar: 'solar-failure', temp: 'server-temperature',
};

/** Gap between repeats of the alarm chime while any alarm is unacknowledged. */
const ALARM_REPEAT_MS = 4000;

export interface NotificationAlarm extends AlarmItem {
  acknowledged?: boolean;
  occurredAt?: string;
}

/**
 * Presentation only: acknowledgment and docking are owned by the caller, not the equipment.
 * Unacknowledged alarms stack, front card on top with the next ones peeking out underneath.
 * Docking (») sends only the front card to the corner badge and the next card takes its place;
 * when every card is docked the badge shows the count, and clicking it brings them all back.
 */
export function AlarmNotification({ items, docked, onDock, onUndock, onAcknowledge, live }: {
  /** False: these are the last known alarms from before the connection was lost. They are shown, but make no sound. */
  live: boolean;
  items: readonly NotificationAlarm[];
  docked: 'all' | readonly string[];
  onDock: (id: string) => void;
  onUndock: () => void;
  onAcknowledge: (id: string) => void;
}) {
  const [equipStyle] = useEquipmentStyle();
  const pending = items.filter(item => item.active && !item.acknowledged);
  const visible = docked === 'all' ? [] : pending.filter(item => !docked.includes(item.id));
  const first = visible[0] ?? pending[0];
  // Sound: chime at once for a new alarm, then repeat every few seconds until every alarm is acknowledged.
  // Muting (title bar) silences it; acknowledging the last one stops it.
  const seen = useRef<string[]>([]); const key = pending.map(p => p.id).join('|');
  useEffect(() => {
    if (pending.length === 0 || !live) { seen.current = []; return; }
    if (pending.some(p => !seen.current.includes(p.id))) playAlarmChime();
    seen.current = pending.map(p => p.id);
    const timer = window.setInterval(playAlarmChime, ALARM_REPEAT_MS);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, live]);
  if (!first) return null;
  const expanded = visible.length > 0;

  return (
    <NotificationCard
      title={first.name}
      message={first.source}
      label={live ? 'Alarm · Not acknowledged' : 'Last known · Not live'}
      time={first.occurredAt}
      image={drawing(`/alarms/${iconFile[first.kind]}.svg`, equipStyle)}
      dockIcon={<TriangleAlert size={16} aria-hidden="true" />}
      count={pending.length}
      behind={visible.length - 1}
      stackKey={first.id}
      expanded={expanded}
      onExpandedChange={open => (open ? onUndock() : onDock(first.id))}
      actions={[
        { label: 'Acknowledge', icon: <Check size={16} />, onClick: () => onAcknowledge(first.id) },
        { label: 'View alarm', trailingIcon: <ArrowRight size={16} />, href: `/alarms/#alarm-${first.id}`, onClick: () => onDock(first.id) },
      ]}
      footer={<>{visible.length > 1 && `${visible.length - 1} more unacknowledged · `}Acknowledgment does not clear the alarm.</>}
    />
  );
}

/** Local preview adapter. Replace with confirmed alarm events and acknowledgment API later. */
export function DemoAlarmNotification() {
  const pathname = usePathname();
  const live = useDataState() !== 'offline';
  const { items: alarms, acknowledged, log: alarmLog } = useAlarms();
  // Home opens with every card showing; other pages start docked. The choice is remembered per page.
  const [override, setOverride] = useState<{ path: string; docked: 'all' | string[] } | null>(null);
  const docked = override?.path === pathname ? override.docked : pathname === '/' && live ? [] : 'all';
  const items = alarms.map(item => ({ ...item, acknowledged: acknowledged.includes(item.id), occurredAt: item.active ? alarmLog.find(l => l.state === 'Alarm' && item.name.startsWith(l.name))?.when : undefined }));
  const dock = (id: string) => setOverride({ path: pathname, docked: docked === 'all' ? 'all' : [...docked, id] });
  return <AlarmNotification items={items} docked={docked} onDock={dock} onUndock={() => setOverride({ path: pathname, docked: [] })} onAcknowledge={acknowledge} live={live} />;
}
