'use client';
import type { ControlItem } from '@/lib/types';
import { paths } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';

/** May this account switch `item`? Nobody logged in: the switch works and asks for the PIN. The backend checks everything. */
export function useMayControl(item: ControlItem) {
  const me = usePoll(paths.login).data;
  return !me?.lastUser || me.control.includes(item) || me.alarm;
}
