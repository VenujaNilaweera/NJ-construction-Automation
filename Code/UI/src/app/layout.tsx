import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ThemeProvider } from '@/components/shell/ThemeProvider';
import './globals.css';

export const metadata: Metadata = { title: 'NJ Automation — Building Management System' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" /></head>
      <body><ThemeProvider>{children}</ThemeProvider></body>
    </html>
  );
}
