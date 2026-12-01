'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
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
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  actions?: readonly NotificationAction[];
}

export function NotificationCard({
  title, message, label = 'Notification', time, image, footer,
  dockIcon = <Bell size={16} aria-hidden="true" />, count = 1,
  expanded, onExpandedChange, actions = [],
}: NotificationCardProps) {
  return (
    <aside className={styles.host} aria-label="Notifications">
      <span className={styles.screenReader} role="status" aria-live="polite">{title}</span>
      {!expanded ? (
        <button type="button" className={styles.dock} onClick={() => onExpandedChange(true)} aria-label={`Open ${count} notifications`} aria-expanded={false}>
          {dockIcon}<strong>{count}</strong>
        </button>
      ) : (
        <section className={styles.card} aria-label={title}>
          <header className={styles.header}>
            <span className={styles.status}><i />{label}</span>
            <span className={styles.time}>{time}</span>
            <button type="button" className={styles.collapse} onClick={() => onExpandedChange(false)} aria-label="Dock notification" title="Dock notification" aria-expanded={true}><ChevronsRight size={17} aria-hidden="true" /></button>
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
                  <button key={action.label} type="button" className={className} onClick={action.onClick}>
                    {action.icon}{action.label}{action.trailingIcon}
                  </button>
                );
              })}
            </div>
          )}
          {footer && <footer className={styles.footer}>{footer}</footer>}
        </section>
      )}
    </aside>
  );
}

