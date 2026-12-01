'use client';

import { NotificationCard } from '@/components/ui/NotificationCard';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Check, TriangleAlert } from 'lucide-react';
import type { AlarmItem, AlarmKind } from '@/lib/types';
import { alarms, alarmLog } from '@/lib/mock';


const iconFile: Record<AlarmKind, string> = {
  sump: 'water-sump-low-level', tank: 'overhead-tank-low-level',
  pump: 'water-pump-trip', solar: 'solar-failure', temp: 'server-temperature',
};

export interface NotificationAlarm extends AlarmItem {
  acknowledged?: boolean;
  occurredAt?: string;
}

/** Presentation only: acknowledgment is owned by the caller, not the equipment. */
export function AlarmNotification({ items, expanded, onExpandedChange, onAcknowledge, sample = false }: {
  items: readonly NotificationAlarm[];
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onAcknowledge: (id: string) => void;
  sample?: boolean;
}) {
  const pending = items.filter(item => item.active && !item.acknowledged);
  const first = pending[0];
  if (!first) return null;

  return (
    <NotificationCard
      title={first.name}
      message={first.source}
      label="Alarm · Not acknowledged"
      time={first.occurredAt ?? (sample ? 'Sample' : undefined)}
      image={`/alarms/${iconFile[first.kind]}.svg`}
      dockIcon={<TriangleAlert size={16} aria-hidden="true" />}
      count={pending.length}
      expanded={expanded}
      onExpandedChange={onExpandedChange}
      actions={[
        { label: 'Acknowledge', icon: <Check size={16} />, onClick: () => onAcknowledge(first.id) },
        { label: 'View alarm', trailingIcon: <ArrowRight size={16} />, href: `/alarms/#alarm-${first.id}`, onClick: () => onExpandedChange(false) },
      ]}
      footer={<>{pending.length > 1 && `${pending.length - 1} more unacknowledged · `}{sample && 'Sample data · '}Acknowledgment does not clear the alarm.</>}
    />
  );
}

/** Local preview adapter. Replace with confirmed alarm events and acknowledgment API later. */
export function DemoAlarmNotification() {
  const pathname = usePathname();
  const [acknowledged, setAcknowledged] = useState<string[]>([]);
  const [override, setOverride] = useState<{ path: string; expanded: boolean } | null>(null);
  const expanded = override?.path === pathname ? override.expanded : pathname === '/';
  const items = alarms.map(item => ({ ...item, acknowledged: acknowledged.includes(item.id), occurredAt: item.id === 'temp' ? alarmLog[0]?.when : undefined }));
  return <AlarmNotification items={items} expanded={expanded} onExpandedChange={value => setOverride({ path: pathname, expanded: value })} onAcknowledge={id => setAcknowledged(previous => previous.includes(id) ? previous : [...previous, id])} sample />;
}
