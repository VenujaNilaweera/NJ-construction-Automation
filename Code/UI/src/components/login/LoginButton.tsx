'use client';
import { loginApi, paths } from '@/lib/api/client';
import { refresh, usePoll } from '@/lib/api/usePoll';
import { askLogin, setToken } from '@/lib/session';
import { Icon } from '@/components/ui/Icon';

/** Title bar: who is logged in. Click to log in or out. */
export function LoginButton() {
  const { data, error } = usePoll(paths.login);
  if (!data || error) return null;
  const logout = () => void loginApi.logout().catch(() => {}).finally(() => { setToken(''); void refresh(paths.login); });
  return data.user
    ? <button className="theme" onClick={logout} title="Click to log out"><Icon name="user" size={13} />{data.user} · Log out</button>
    : <button className="theme" onClick={() => void askLogin()} title="Controls are locked"><Icon name="lock" size={13} />{data.setupNeeded ? 'Create login' : 'Log in'}</button>;
}
