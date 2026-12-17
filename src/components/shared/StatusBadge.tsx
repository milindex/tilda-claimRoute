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
    tone: 'border-border bg-muted text-foreground',
  },
  IN_REVIEW: {
    icon: Eye,
    tone: 'border-warning-text/20 bg-warning-bg text-warning-text',
  },
  INFO_REQUESTED: {
    icon: HelpCircle,
    tone: 'border-border bg-muted text-foreground',
  },
  APPROVED: {
    icon: CheckCircle2,
    tone: 'border-success-text/20 bg-success-text/10 text-success-text',
  },
  DENIED: {
    icon: XCircle,
    tone: 'border-danger/20 bg-danger/10 text-danger',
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
