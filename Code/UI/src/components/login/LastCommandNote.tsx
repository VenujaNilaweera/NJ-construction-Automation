'use client';
import type { EquipmentCommand } from '@/lib/types';
import { paths } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';

/** "On by Venuja · OFFICE-PC · 8 Dec 17:05", from any PC or phone. */
export function LastCommandNote({ id, on = 'On', off = 'Off' }: { id: EquipmentCommand; on?: string; off?: string }) {
  const c = usePoll(paths.lastCommands).data?.[id];
  if (!c) return null;
  const when = new Date(c.at * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return <div className="as last-command" title={`Last command, sent from ${c.device}`}>{c.on ? on : off} by <b>{c.user}</b> · {c.device} · {when}{c.alarm && ' · alarm, no PIN'}</div>;
}
