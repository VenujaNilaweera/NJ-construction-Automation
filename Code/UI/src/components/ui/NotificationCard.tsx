'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Bell, ChevronsRight } from 'lucide-react';
import styles from '../alarms/AlarmNotification.module.css';

export type NotificationAction = {
  label: string;
  icon?: ReactNode;
  trailingIcon?: ReactNode;
} & ({ href: string; onClick?: () => void } | { href?: never; onClick: () => void });

export interface NotificationCardProps {
  title: string;
  message: string;
  label?: string;
  time?: string;
  image?: string;
  footer?: ReactNode;
  dockIcon?: ReactNode;
  count?: number;
  /** Cards waiting behind this one. Up to two peek out beneath it, like a stack; the next takes its place when this one is dealt with. */
  behind?: number;
  /** Changes when a different card comes to the front (drives the promote animation). */
  stackKey?: string;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  actions?: readonly NotificationAction[];
}

export function NotificationCard({
  title, message, label = 'Notification', time, image, footer,
  dockIcon = <Bell size={16} aria-hidden="true" />, count = 1, behind = 0, stackKey = title,
  expanded, onExpandedChange, actions = [],
}: NotificationCardProps) {
  const [leaving, setLeaving] = useState(false);
  // The front card slides out to the right, then the change is applied (next card takes its place / badge shows).
  const leave = (then: () => void) => {
    if (leaving) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { then(); return; }
    setLeaving(true); window.setTimeout(() => { setLeaving(false); then(); }, 260);
  };
  const prev = useRef(stackKey); const promoted = prev.current !== stackKey;
  useEffect(() => { prev.current = stackKey; }, [stackKey]);
  return (
    <aside className={styles.host} aria-label="Notifications">
      <span className={styles.screenReader} role="status" aria-live="polite">{title}</span>
      {!expanded ? (
        <button type="button" className={styles.dock} onClick={() => onExpandedChange(true)} aria-label={`Open ${count} notifications`} aria-expanded={false}>
          {dockIcon}<strong>{count}</strong>
        </button>
      ) : (
        <div className={styles.stack}>
        {count > 0 && <span className={styles.badge} aria-hidden="true">{count}</span>}
        {Array.from({ length: Math.min(behind, 2) }, (_, i) => <span key={i} className={styles.layer} style={{ ['--n' as string]: i + 1 } as CSSProperties} aria-hidden="true" />)}
        <section key={stackKey} className={`${styles.card} ${promoted ? styles.promote : ''} ${leaving ? styles.leaving : ''}`} aria-label={title}>
          <header className={styles.header}>
            <span className={styles.status}><i />{label}</span>
            <span className={styles.time}>{time}</span>
            <button type="button" className={styles.collapse} onClick={() => leave(() => onExpandedChange(false))} aria-label="Dock notification" title="Dock notification" aria-expanded={true}><ChevronsRight size={17} aria-hidden="true" /></button>
          </header>
          <div className={styles.details}>
            {image && <img className={styles.icon} src={image} alt="" />}
            <div><h2>{title}</h2><p>{message}</p></div>
          </div>
          {actions.length > 0 && (
            <div className={styles.actions} style={{ gridTemplateColumns: actions.length === 1 ? '1fr' : undefined }}>
              {actions.map((action, index) => {
                const className = index === 0 ? styles.ack : styles.view;
                return action.href ? (
                  <Link key={action.label} href={action.href} className={className} onClick={action.onClick}>
                    {action.icon}{action.label}{action.trailingIcon}
                  </Link>
                ) : (
                  <button key={action.label} type="button" className={className} onClick={() => leave(() => action.onClick?.())}>
                    {action.icon}{action.label}{action.trailingIcon}
                  </button>
                );
              })}
            </div>
          )}
          {footer && <footer className={styles.footer}>{footer}</footer>}
        </section>
        </div>
      )}
    </aside>
  );
}

