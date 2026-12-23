const WIB_OFFSET = '+07:00';

export const WIB_TIMEZONE = 'Asia/Jakarta';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Start of a WIB calendar day expressed as a UTC Date. */
export function wibDayStart(dateOnly: string): Date {
  return new Date(`${dateOnly}T00:00:00${WIB_OFFSET}`);
}

/** Start of the next WIB calendar day (exclusive upper bound). */
export function wibNextDayStart(dateOnly: string): Date {
  const start = wibDayStart(dateOnly);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}

export function todayWib(now = new Date()): string {
  const shifted = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

export function wibInvoiceDate(now = new Date()): string {
  const shifted = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10).replace(/-/g, '');
}

/**
 * Parses a filter bound. Date-only values are interpreted as a WIB calendar day
 * (start boundary for `from`, inclusive end boundary for `to`).
 */
export function parseFilterBoundary(value: string, edge: 'from' | 'to'): Date {
  if (DATE_ONLY.test(value)) {
    if (!isValidDateOnly(value)) {
      throw new RangeError('INVALID_DATE');
    }
    return edge === 'from' ? wibDayStart(value) : wibNextDayStart(value);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new RangeError('INVALID_DATE');
  }
  return parsed;
}
