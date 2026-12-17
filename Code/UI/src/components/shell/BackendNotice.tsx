'use client';
import { paths, type ApiError } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';
import { Chip } from '@/components/ui/primitives';

/** One line above a live screen when its values are not current or a command failed. Renders nothing when all is well. */
export function BackendNotice({ error }: { error?: ApiError }) {
  const status = usePoll(paths.status).data;
  const text = error?.status === 0 ? 'Backend not reachable · values are not live'
    : error ? error.message
    : status?.problem ? `${status.problem} · values are not live` : undefined;
  return text ? <div role="status" style={{ marginBottom: 14 }}><Chip tone="bad">{text}</Chip></div> : null;
}
