import type { Metadata } from 'next';
import { ClaimDetail } from '@/features/claim-detail/ClaimDetail';
import { requireSession } from '@/lib/auth/session';
import { isServiceError } from '@/lib/format';
import { claimService, type ClaimDetail as ClaimDetailData } from '@/services/claimService';

interface ClaimPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ simulate?: string | string[] }>;
}

interface ClaimMetadataProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: ClaimMetadataProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Claim ${id}` };
}

export default async function ClaimPage({ params, searchParams }: ClaimPageProps) {
  const { id } = await params;
  const { simulate } = await searchParams;

  await requireSession();

  const simulateError =
    process.env.NODE_ENV !== 'production' &&
    (Array.isArray(simulate) ? simulate.includes('error') : simulate === 'error');

  let initialClaim: ClaimDetailData | null = null;

  if (!simulateError) {
    try {
      initialClaim = await claimService.getClaim(id);
    } catch (error) {
      // Claims registered in the browser live in the client-side mock store only, so a
      // server-side miss falls through to the client query (which renders not-found when
      // the claim is missing there too).
      if (!(isServiceError(error) && error.code === 'NOT_FOUND')) {
        throw error;
      }
    }
  }

  return <ClaimDetail claimId={id} initialClaim={initialClaim} simulateError={simulateError} />;
}
