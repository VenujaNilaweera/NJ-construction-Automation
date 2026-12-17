import type { ReactNode } from 'react';

/** A titled block of setting rows. */
export function Group({ title, right, children, foot }: { title: string; right?: ReactNode; children: ReactNode; foot?: ReactNode }) {
  return (
    <section className="sg">
      <header className="sg-head"><h3>{title}</h3>{right}</header>
      <div className="sg-body">{children}</div>
      {foot && <footer className="sg-foot">{foot}</footer>}
    </section>
  );
}

/** One setting: its name and a short hint on the left, the value or control on the right. */
export function Row({ title, hint, children }: { title: string; hint?: ReactNode; children?: ReactNode }) {
  return (
    <div className="sr">
      <div className="sr-text"><b>{title}</b>{hint && <span>{hint}</span>}</div>
      {children && <div className="sr-ctl">{children}</div>}
    </div>
  );
}

export const Value = ({ children, bad }: { children: ReactNode; bad?: boolean }) => <span className={`sr-val${bad ? ' bad' : ''}`}>{children}</span>;
