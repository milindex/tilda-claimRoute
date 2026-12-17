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
    tone: 'border-danger/20 bg-danger/10 text-danger',
  },
  MEDIUM: {
    label: 'Medium',
    icon: AlertCircle,
    tone: 'border-warning-text/20 bg-warning-bg text-warning-text',
  },
  LOW: {
    label: 'Low',
    icon: Info,
    tone: 'border-border bg-muted text-foreground',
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
