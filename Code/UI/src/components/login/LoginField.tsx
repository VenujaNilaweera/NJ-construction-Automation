'use client';
import { useId, useState } from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';

/** A form field with an icon. `pin`: numbers only, hidden, with an eye button to show them. */
export function LoginField({ label, value, onChange, icon, pin, secret, max, autoFocus }:
  { label: string; value: string; onChange: (v: string) => void; icon: IconName; pin?: boolean; /** hidden with an eye button, any characters (the developer password) */ secret?: boolean; max: number; autoFocus?: boolean }) {
  const hide = pin || secret;
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="lf">
      <label htmlFor={id}>{label}</label>
      <span className="lf-in">
        <Icon name={icon} size={19} />
        <input id={id} type={hide && !shown ? 'password' : 'text'} inputMode={pin ? 'numeric' : undefined} maxLength={max} value={value} autoFocus={autoFocus}
          autoComplete="off" spellCheck={false} onChange={e => onChange(pin ? e.target.value.replace(/\D/g, '') : e.target.value)} />
        {hide && <button type="button" className="lf-eye" onClick={() => setShown(s => !s)} aria-label={shown ? 'Hide' : 'Show'} aria-pressed={shown}><Icon name={shown ? 'eyeoff' : 'eye'} size={19} /></button>}
      </span>
    </div>
  );
}
