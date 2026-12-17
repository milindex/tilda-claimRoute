import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Inter } from 'next/font/google';
import './globals.css';
import packageJson from '../../package.json';
import { Providers } from './providers';
import { FooterMeta } from '@/components/shared/FooterMeta';
import { HeaderQuickSearch } from '@/components/shared/HeaderQuickSearch';
import { LogoutButton } from '@/components/shared/LogoutButton';
import { PrimaryNav } from '@/components/shared/PrimaryNav';
import { SkipLink } from '@/components/shared/SkipLink';
import { GlobalShortcuts } from '@/features/shared/GlobalShortcuts';
import { DebugPanel } from '@/features/debug/DebugPanel';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'ClaimRoute',
    template: '%s · ClaimRoute',
  },
  description: 'Claims triage workspace',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Providers>
          <GlobalShortcuts />
          <DebugPanel />
          <SkipLink />
          <header className="border-b border-border bg-card">
            <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:gap-x-6 md:px-6">
              <Link
                href="/"
                className="flex items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-safe:transition-opacity motion-safe:duration-150 motion-safe:ease-out"
              >
                <span
                  aria-hidden="true"
                  className="inline-block size-2 shrink-0 rounded-full bg-primary"
                />
                <span className="flex flex-col">
                  <span className="text-base font-semibold leading-tight text-foreground">
                    ClaimRoute
                  </span>
                  <span className="text-xs leading-tight text-muted-foreground">
                    Claims triage workspace
                  </span>
                </span>
              </Link>
              <PrimaryNav />
              <div className="ml-auto flex w-full flex-wrap items-center justify-end gap-2 md:w-auto md:flex-nowrap md:gap-3">
                <HeaderQuickSearch className="w-full sm:w-64 md:w-56 lg:w-72" />
                <span className="text-xs text-muted-foreground sm:text-sm">Super Admin</span>
                <LogoutButton />
              </div>
            </div>
          </header>
          <main
            id="main"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:px-6 md:py-8"
          >
            {children}
          </main>
          <footer className="border-t border-border">
            <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-2 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between md:px-6">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-medium text-foreground">
                  ClaimRoute v{packageJson.version}
                </span>
                <span aria-hidden="true" className="text-border">
                  |
                </span>
                <span>Environment: Demo</span>
                <span aria-hidden="true" className="text-border">
                  |
                </span>
                <span>Data resets on reload</span>
              </div>
              <FooterMeta />
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
