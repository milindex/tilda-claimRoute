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
    tone: 'border-teal-200 bg-teal-50 text-teal-900',
  },
  STANDARD: {
    icon: ClipboardList,
    tone: 'border-slate-200 bg-slate-50 text-slate-800',
  },
  SPECIALIST_INJURY: {
    icon: HeartPulse,
    tone: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-900',
  },
  INVESTIGATE: {
    icon: ShieldAlert,
    tone: 'border-amber-200 bg-amber-50 text-amber-900',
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
