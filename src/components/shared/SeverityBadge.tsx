import { AlertCircle, AlertTriangle, Info, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { Severity } from '@/domain/types';
import { cn } from '@/lib/cn';

export interface SeverityBadgeProps {
  severity: Severity;
  className?: string;
}

const SEVERITY_DISPLAY: Record<Severity, { label: string; icon: LucideIcon; tone: string }> = {
  HIGH: {
    label: 'High',
    icon: AlertTriangle,
    tone: 'border-red-200 bg-red-50 text-red-900',
  },
  MEDIUM: {
    label: 'Medium',
    icon: AlertCircle,
    tone: 'border-amber-200 bg-amber-50 text-amber-900',
  },
  LOW: {
    label: 'Low',
    icon: Info,
    tone: 'border-sky-200 bg-sky-50 text-sky-900',
  },
};

/** Flag severity badge with text and a decorative icon. */
export function SeverityBadge({ severity, className }: SeverityBadgeProps) {
  const { label, icon: Icon, tone } = SEVERITY_DISPLAY[severity];

  return (
    <Badge variant="outline" className={cn(tone, className)}>
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  );
}
