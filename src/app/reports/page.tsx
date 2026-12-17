import type { Metadata } from 'next';
import { ReportView } from '@/features/reports/ReportView';
import { requireSession } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Reports',
};

export default async function ReportsPage() {
  await requireSession();
  return <ReportView />;
}
