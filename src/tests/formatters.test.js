import { describe, expect, it } from 'vitest';
import { formatCurrency, formatShortDate, getGreetingByHour } from '../utils/formatters';

describe('Formatters Utility', () => {
  it('formats INR and converted currencies properly', () => {
    expect(formatCurrency(30000, 'INR')).toBe('₹30,000');
    expect(formatCurrency(12000, 'INR', { compact: true })).toBe('₹12.0k');
    expect(formatCurrency(10000, 'USD')).toContain('$');
    expect(formatCurrency(10000, 'EUR')).toContain('€');
  });

  it('returns time-appropriate greeting', () => {
    expect(getGreetingByHour(new Date('2026-12-07T09:00:00'))).toBe('Good morning');
    expect(getGreetingByHour(new Date('2026-12-07T14:00:00'))).toBe('Good afternoon');
    expect(getGreetingByHour(new Date('2026-12-07T20:00:00'))).toBe('Good evening');
  });

  it('formats ISO date strings cleanly', () => {
    const formatted = formatShortDate('2026-12-07');
    expect(formatted).toContain('2026');
    expect(formatted).toContain('Dec');
  });
});
