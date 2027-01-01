export const APP_TIMEZONE = 'Asia/Kolkata';

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Formats a Date object as an Asia/Kolkata (IST) calendar date string (YYYY-MM-DD).
 */
export function formatISTDate(date: Date = new Date()): string {
  return istDateFormatter.format(date);
}

/**
 * Returns today's calendar date string (YYYY-MM-DD) in Asia/Kolkata (IST).
 */
export function getISTToday(): string {
  return formatISTDate(new Date());
}

/**
 * Backward-compatible wrapper preserved for existing imports.
 * Delegates to formatISTDate so all callers align with Asia/Kolkata (IST).
 */
export function formatLocalDate(date: Date): string {
  return formatISTDate(date);
}
