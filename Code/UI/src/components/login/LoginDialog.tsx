'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { loginApi, paths } from '@/lib/api/client';
import { refresh, usePoll } from '@/lib/api/usePoll';
import { getToken, onLoginNeeded, setToken } from '@/lib/session';
import { playShake, usePopupMotion } from '@/lib/motion';
import { LoginField } from './LoginField';

const TOUCH_EVERY_MS = 20000;
/** This name asks for the developer password instead of a PIN. (The name is no secret: the password is checked by the server.) */
const isDeveloper = (name: string) => name.trim().toLowerCase() === 'venusdv';

/**
 * Username and PIN. Mounted once in app/layout.tsx.
 * Watching needs no login. It opens by itself when an action needs the PIN; after that the PIN is not asked
 * again until the app was not used for 10 minutes, or is closed.
 */
export function LoginDialog() {
  const status = usePoll(paths.login).data;
  const setup = !!status?.setupNeeded;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const back = usePopupMotion(open);
  const answer = useRef<((ok: boolean) => void) | undefined>(undefined);
  const lastUser = useRef('');
  lastUser.current = status?.lastUser ?? lastUser.current;

  const close = (ok: boolean) => { setOpen(false); setPin(''); setAgain(''); setProblem(undefined); answer.current?.(ok); answer.current = undefined; };
  useEffect(() => onLoginNeeded(() => {
    answer.current?.(false); // only one question at a time
    setName(n => lastUser.current || n);
    setOpen(true);
    return new Promise<boolean>(resolve => { answer.current = resolve; });
  }), []);

  // Using the screen keeps the login open. The backend decides when it has timed out.
  const loggedIn = !!status?.user;
  useEffect(() => {
    if (!loggedIn) return;
    let last = 0;
    const used = () => { if (Date.now() - last > TOUCH_EVERY_MS) { last = Date.now(); void loginApi.touch().catch(() => {}); } };
    window.addEventListener('pointerdown', used);
    window.addEventListener('keydown', used);
    return () => { window.removeEventListener('pointerdown', used); window.removeEventListener('keydown', used); };
  }, [loggedIn]);

  if (!open) return null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (setup && pin !== again) { setProblem('The two PINs are not the same'); return; }
    setBusy(true);
    const old = getToken();
    (setup ? loginApi.setup(name, pin) : loginApi.login(name, pin)).then(
      r => { if (old) void loginApi.logout().catch(() => {}); setToken(r.token); void refresh(paths.login); close(true); },
      (err: Error) => { playShake(back.current?.firstElementChild); setProblem(err.message); setPin(''); setAgain(''); },
    ).finally(() => setBusy(false));
  };
  return (
    <div className="login-back" ref={back} onKeyDown={e => e.key === 'Escape' && close(false)}>
      <form className="login-box" role="dialog" aria-modal="true" aria-label={setup ? 'Create the first admin' : 'Log in'} onSubmit={submit}>
        <div className="login-head">
          <img src="/branding/bms-icon.svg" alt="" width={68} height={68} />
          <h2>{setup ? 'Create the first admin' : 'Log in'}</h2>
          <p>{status?.damaged ? 'The login file is damaged. Control is locked.' : setup ? 'This person adds the other users.' : 'Enter your PIN to control the building.'}</p>
        </div>
        <LoginField label="Username" icon="user" max={20} value={name} onChange={setName} autoFocus={!name} />
        {!setup && isDeveloper(name)
          ? <LoginField label="Password" icon="lock" secret max={64} value={pin} onChange={setPin} autoFocus={!!name} />
          : <LoginField label={setup ? 'PIN (6 numbers)' : 'PIN'} icon="lock" pin max={setup ? 6 : 12} value={pin} onChange={setPin} autoFocus={!!name} />}
        {setup && <LoginField label="PIN again" icon="lock" pin max={6} value={again} onChange={setAgain} />}
        <div className="login-problem" role="alert">{problem}</div>
        <button type="submit" className="login-go" disabled={busy || !name || pin.length < 6}>{busy ? 'Please wait…' : setup ? 'Create admin' : 'Log in'}</button>
        <button type="button" className="login-cancel" onClick={() => close(false)}>Cancel</button>
      </form>
    </div>
  );
}
