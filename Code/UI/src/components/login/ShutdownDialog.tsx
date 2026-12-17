'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, paths, shutdownServer } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';
import { playShake, usePopupMotion } from '@/lib/motion';
import { LoginField } from './LoginField';

/** Opens from the tray menu "Shut down server". Mounted once in app/layout.tsx. */
export function ShutdownDialog() {
  const status = usePoll(paths.login).data;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const back = usePopupMotion(open);
  useEffect(() => window.njDesktop?.onAskShutdown(() => { setPin(''); setProblem(undefined); setOpen(true); }), []);

  if (!open) return null;
  const needPin = !status?.setupNeeded;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    shutdownServer(name, pin).then(
      () => window.njDesktop?.quit(),
      (err: ApiError) => {
        if (err.status === 0) window.njDesktop?.quit(); // the server is not running: nothing to protect
        else { playShake(back.current?.firstElementChild); setProblem(err.message); setPin(''); }
      },
    ).finally(() => setBusy(false));
  };
  return (
    <div className="login-back" ref={back} onKeyDown={e => e.key === 'Escape' && setOpen(false)}>
      <form className="login-box" role="dialog" aria-modal="true" aria-label="Shut down server" onSubmit={submit}>
        <div className="login-head">
          <img src="/branding/bms-icon.svg" alt="" width={68} height={68} />
          <h2>Shut down server</h2>
          <p>Recording and phone logins stop. Your name is saved.</p>
        </div>
        {needPin && <LoginField label="Admin username" icon="user" max={20} value={name} onChange={setName} autoFocus />}
        {needPin && <LoginField label="PIN" icon="lock" pin max={12} value={pin} onChange={setPin} />}
        <div className="login-problem" role="alert">{problem}</div>
        <button type="submit" className="login-go danger" disabled={busy || (needPin && (!name || pin.length < 6))}>Shut down</button>
        <button type="button" className="login-cancel" onClick={() => setOpen(false)}>Keep running</button>
      </form>
    </div>
  );
}
