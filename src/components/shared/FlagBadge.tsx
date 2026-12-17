import { Flag } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { Flag as ClaimFlag } from '@/domain/types';
import { cn } from '@/lib/cn';

export interface FlagBadgeProps {
  flag: ClaimFlag;
  className?: string;
}

/** Claim flag chip: short label text plus a decorative icon; detail shown as a tooltip. */
export function FlagBadge({ flag, className }: FlagBadgeProps) {
  return (
    <Badge
      variant="outline"
      title={flag.detail}
      className={cn('border-border bg-muted/60 text-foreground', className)}
    >
      <Flag aria-hidden="true" />
      {flag.label}
    </Badge>
  );
}
