import { ServiceError } from '@/services/errors';

const moneyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});

/** Formats a whole-dollar USD amount, e.g. 52000 -> "$52,000". */
export function formatMoney(amount: number): string {
  return moneyFormatter.format(amount);
}

/** Formats an ISO date/datetime as day month year, e.g. "17 Dec 2026" (UTC-safe). */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return dateFormatter.format(date);
}

/** Formats an ISO datetime as day month year and 24-hour time, e.g. "17 Dec 2026, 14:30" (UTC-safe). */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return dateTimeFormatter.format(date);
}

/** Formats an age in whole days, e.g. 5 -> "5 days", 1 -> "1 day". */
export function formatAgeDays(ageDays: number): string {
  const days = Number.isFinite(ageDays) ? Math.max(0, Math.floor(ageDays)) : 0;
  return days === 1 ? '1 day' : `${days} days`;
}

export function isServiceError(error: unknown): error is ServiceError {
  return error instanceof ServiceError;
}

const SERVICE_ERROR_MESSAGES: Record<Exclude<ServiceError['code'], 'VALIDATION_FAILED'>, string> = {
  NOT_FOUND: 'This claim could not be found.',
  VERSION_CONFLICT: 'This claim was updated by someone else. Refresh to see the latest version.',
  INVALID_TRANSITION: "This action is not available for the claim's current status.",
  UNAVAILABLE: 'The service is temporarily unavailable. Try again.',
};

const UNKNOWN_ERROR_MESSAGE = 'Something went wrong. Please try again.';

/** Maps a ServiceError to a safe, user-facing message (AGENT.md Section 8.3). */
export function getServiceErrorMessage(error: unknown): string {
  if (error instanceof ServiceError) {
    if (error.code === 'VALIDATION_FAILED') {
      return error.message.length > 0 ? error.message : UNKNOWN_ERROR_MESSAGE;
    }
    return SERVICE_ERROR_MESSAGES[error.code];
  }
  return UNKNOWN_ERROR_MESSAGE;
}
