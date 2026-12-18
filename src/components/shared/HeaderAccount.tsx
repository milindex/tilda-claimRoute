'use client';

import { usePathname } from 'next/navigation';
import { LogoutButton } from '@/components/shared/LogoutButton';

/** Reviewer label and sign-out control; hidden on the login screen. */
export function HeaderAccount() {
  const pathname = usePathname();

  if (pathname === '/login') return null;

  return (
    <>
      <span className="text-xs text-muted-foreground sm:text-sm">Super Admin</span>
      <LogoutButton />
    </>
  );
}
