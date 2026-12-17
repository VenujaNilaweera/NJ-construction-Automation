'use client';
import { useState } from 'react';
import { downloadActivity, loginApi, paths } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';
import { useLoaded } from '@/lib/api/useLoaded';
import { Card, Chip, ReportButton } from '@/components/ui/primitives';

/** Settings > Activity log: who did what, and which admin allowed them. Admins only. */
export function ActivityLog() {
  const admin = !!usePoll(paths.login).data?.admin;
  const { data, error } = useLoaded(`activity|${admin}`, () => (admin ? loginApi.activity() : Promise.resolve(undefined)), 5000);
  const [problem, setProblem] = useState<string>();
  const message = !admin ? 'Log in as an admin to see the activity log.' : problem ?? error ?? (!data ? 'Loading…' : !data.ready ? 'Run Database\\04_activity_log.sql once in MySQL Workbench. Nothing is saved to the log before that.' : data.items.length === 0 ? 'Nothing recorded yet.' : undefined);
  return (
    <Card title="ACTIVITY LOG" style={{ flex: 1, minHeight: 0 }} right={admin && data?.ready ? <ReportButton icon="dl" onClick={() => { setProblem(undefined); downloadActivity().catch((e: Error) => setProblem(e.message)); }}>Export Excel</ReportButton> : undefined}>
      {message && <div className="as" style={{ fontSize: 15 }}>{message}</div>}
      {admin && !!data?.items.length && (
        <div className="scroll-list" style={{ flex: 1, minHeight: 0 }}>
          <table className="activity">
            <thead><tr><th>Time</th><th>What</th><th>By</th><th>Authorized by</th><th>Device</th></tr></thead>
            <tbody>{data.items.map(i => (
              <tr key={i.id}><td>{i.when}</td><td><Chip tone={i.kind === 'command' ? 'good' : i.action.startsWith('Wrong') ? 'bad' : 'info'}>{i.kind}</Chip> {i.action}</td><td><b>{i.who}</b></td><td>{i.authorizedBy || '—'}</td><td>{i.device}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
