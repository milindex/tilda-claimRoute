import type { Metadata } from 'next';
import { NewClaimForm } from '@/features/claim-intake/NewClaimForm';
import { requireSession } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Register claim',
};

export default async function NewClaimPage() {
  await requireSession();
  return <NewClaimForm />;
}
