'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';

const NAV_ITEMS = [
  {
    href: '/',
    label: 'Queue',
    match: (pathname: string) => pathname === '/' || pathname.startsWith('/claims'),
  },
  {
    href: '/dashboard',
    label: 'Dashboard',
    match: (pathname: string) => pathname === '/dashboard' || pathname.startsWith('/dashboard/'),
  },
  {
    href: '/reports',
    label: 'Reports',
    match: (pathname: string) => pathname === '/reports' || pathname.startsWith('/reports/'),
  },
] as const;

export function PrimaryNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Primary" className="order-last w-full md:order-none md:ml-2 md:w-auto">
      <ul className="flex flex-wrap items-center gap-1">
        {NAV_ITEMS.map((item) => {
          const isActive = item.match(pathname ?? '');
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out md:min-h-8',
                  isActive
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
