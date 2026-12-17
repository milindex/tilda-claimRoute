import { ClipboardList, HeartPulse, ShieldAlert, Zap, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { QUEUE_LABELS } from '@/domain/constants';
import type { Queue } from '@/domain/types';
import { cn } from '@/lib/cn';

export interface QueueBadgeProps {
  queue: Queue;
  className?: string;
}

const QUEUE_DISPLAY: Record<Queue, { icon: LucideIcon; tone: string }> = {
  FAST_TRACK: {
    icon: Zap,
    tone: 'border-border bg-muted text-foreground',
  },
  STANDARD: {
    icon: ClipboardList,
    tone: 'border-border bg-muted text-foreground',
  },
  SPECIALIST_INJURY: {
    icon: HeartPulse,
    tone: 'border-border bg-muted text-foreground',
  },
  INVESTIGATE: {
    icon: ShieldAlert,
    tone: 'border-warning-text/20 bg-warning-bg text-warning-text',
  },
};

/** Routing queue badge: label text plus a decorative icon. */
export function QueueBadge({ queue, className }: QueueBadgeProps) {
  const { icon: Icon, tone } = QUEUE_DISPLAY[queue];

  return (
    <Badge variant="outline" className={cn(tone, className)}>
      <Icon aria-hidden="true" />
      {QUEUE_LABELS[queue]}
    </Badge>
  );
}
