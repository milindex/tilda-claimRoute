import type { Metadata } from 'next';
import { DashboardOverview } from '@/features/dashboard/DashboardOverview';
import { requireSession } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Dashboard',
};

export default async function DashboardPage() {
  await requireSession();
  return <DashboardOverview />;
}
