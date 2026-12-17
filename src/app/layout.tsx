import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';
import { LogoutButton } from '@/components/shared/LogoutButton';
import { PrimaryNav } from '@/components/shared/PrimaryNav';
import { SimulatedNotice } from '@/components/shared/SimulatedNotice';
import { SkipLink } from '@/components/shared/SkipLink';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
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
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Providers>
          <SkipLink />
          <header className="border-b border-border bg-card">
            <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:gap-x-6 md:px-6">
              <Link
                href="/"
                className="flex items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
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
              <div className="ml-auto flex items-center gap-2 md:gap-4">
                <span className="text-xs text-muted-foreground sm:text-sm">
                  Reviewer (simulated)
                </span>
                <LogoutButton />
              </div>
            </div>
          </header>
          <div className="mx-auto w-full max-w-[1280px] px-4 pt-4 md:px-6 md:pt-6">
            <SimulatedNotice />
          </div>
          <main
            id="main"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:px-6 md:py-8"
          >
            {children}
          </main>
          <footer className="border-t border-border">
            <div className="mx-auto w-full max-w-[1280px] px-4 py-4 text-xs text-muted-foreground md:px-6">
              <p>All data is fictional.</p>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
