import { CheckCircle2, CircleDot, Eye, HelpCircle, XCircle, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { STATUS_LABELS } from '@/domain/constants';
import type { ClaimStatus } from '@/domain/types';
import { cn } from '@/lib/cn';

export interface StatusBadgeProps {
  status: ClaimStatus;
  className?: string;
}

const STATUS_DISPLAY: Record<ClaimStatus, { icon: LucideIcon; tone: string }> = {
  OPEN: {
    icon: CircleDot,
    tone: 'border-sky-200 bg-sky-50 text-sky-900',
  },
  IN_REVIEW: {
    icon: Eye,
    tone: 'border-amber-200 bg-amber-50 text-amber-900',
  },
  INFO_REQUESTED: {
    icon: HelpCircle,
    tone: 'border-violet-200 bg-violet-50 text-violet-900',
  },
  APPROVED: {
    icon: CheckCircle2,
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  },
  DENIED: {
    icon: XCircle,
    tone: 'border-red-200 bg-red-50 text-red-900',
  },
};

/** Claim status badge: text plus a decorative icon so colour is never the only cue. */
export function StatusBadge({ status, className }: StatusBadgeProps) {
  const { icon: Icon, tone } = STATUS_DISPLAY[status];

  return (
    <Badge variant="outline" className={cn(tone, className)}>
      <Icon aria-hidden="true" />
      {STATUS_LABELS[status]}
    </Badge>
  );
}
