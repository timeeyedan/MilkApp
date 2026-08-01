import { endOfMonth, format, parseISO } from 'date-fns';

const DISPLAY_FORMAT = 'dd/MM/yyyy';

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export function formatDate(date: string | Date): string {
  const value = typeof date === 'string' ? parseISO(date) : date;
  return format(value, DISPLAY_FORMAT);
}

export function formatDateTime(date: string | Date): string {
  const value = typeof date === 'string' ? parseISO(date) : date;
  return format(value, `${DISPLAY_FORMAT} hh:mm a`);
}

export function toISODateString(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function monthDateRange(month: number, year: number): { start: string; end: string } {
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const end = toISODateString(endOfMonth(new Date(year, month - 1, 1)));
  return { start, end };
}

export function previousMonthYear(month: number, year: number): { month: number; year: number } {
  return month === 1 ? { month: 12, year: year - 1 } : { month: month - 1, year };
}
