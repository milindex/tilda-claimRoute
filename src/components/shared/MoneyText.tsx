import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/cn';

export interface MoneyTextProps {
  amount: number;
  className?: string;
}

/** Renders a USD amount with tabular numerals for stable column alignment. */
export function MoneyText({ amount, className }: MoneyTextProps) {
  return <span className={cn('tabular-nums', className)}>{formatMoney(amount)}</span>;
}
