import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ThemeProvider } from '@/components/shell/ThemeProvider';
import { DemoAlarmNotification } from '@/components/alarms/AlarmNotification';
import { LoginDialog } from '@/components/login/LoginDialog';
import { ShutdownDialog } from '@/components/login/ShutdownDialog';
import { ReminderBell } from '@/components/schedule/ReminderBell';
import { PageTransitions } from '@/components/shell/PageTransitions';
import { AlarmFeed } from '@/lib/api/AlarmFeed';
import '@fontsource-variable/inter';
import './globals.css';

export const metadata: Metadata = { title: 'NJ Consultants — Building Management System' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      {/* Apply the saved theme before first paint (no dark-to-light flash on load). */}
      <head>
        {/* Main-menu photo: fetched with the page so it is there on the first frame (no late pop-in). */}
        <link rel="preload" as="image" href="/images/building-hero.jpg" fetchPriority="high" />
        <script dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('nj-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}" }} />
      </head>
      <body><ThemeProvider>{children}<AlarmFeed /><DemoAlarmNotification /><ReminderBell /><PageTransitions /><LoginDialog /><ShutdownDialog /></ThemeProvider></body>
    </html>
  );
}
