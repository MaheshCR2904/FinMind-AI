export const CURRENCY_CONFIG = {
  INR: { symbol: '₹', locale: 'en-IN', rate: 1, label: 'INR (₹) — Indian Rupee' },
  USD: { symbol: '$', locale: 'en-US', rate: 0.012, label: 'USD ($) — US Dollar' },
  EUR: { symbol: '€', locale: 'de-DE', rate: 0.011, label: 'EUR (€) — Euro' },
  GBP: { symbol: '£', locale: 'en-GB', rate: 0.0094, label: 'GBP (£) — British Pound' },
};

/**
 * Formats a numeric amount (stored internally in INR) into the active currency.
 */
export function formatCurrency(amountInInr, currency = 'INR', options = {}) {
  const cfg = CURRENCY_CONFIG[currency] || CURRENCY_CONFIG.INR;
  const converted = (Number(amountInInr) || 0) * cfg.rate;
  const { compact = false, showDecimals = false } = options;

  if (compact && Math.abs(converted) >= 100000 && currency === 'INR') {
    return `${cfg.symbol}${(converted / 100000).toFixed(1)}L`;
  }
  if (compact && Math.abs(converted) >= 1000) {
    return `${cfg.symbol}${(converted / 1000).toFixed(1)}k`;
  }

  return new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(converted);
}

export function formatShortDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function getGreetingByHour(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function downloadTextFile(filename, content, mimeType = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportTransactionsToCsv(transactions, filename = 'finmind-transactions.csv') {
  const headers = ['ID', 'Date', 'Title', 'Category', 'Type', 'Amount (INR)', 'Payment Method', 'Notes'];
  const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = transactions.map((t) =>
    [t.id, t.date, t.title, t.category, t.type, t.amount, t.paymentMethod || 'UPI', t.notes || '']
      .map(escape)
      .join(',')
  );
  const csv = [headers.join(','), ...rows].join('\n');
  downloadTextFile(filename, csv);
}
