import apiClient from './apiClient';
import { EXPENSE_CATEGORIES } from '../utils/financialCalculations';

// Phase 5 Document Intelligence flag (enable once Flask /api/documents/* routes are implemented)
const USE_LIVE_DOC_BACKEND = false;

const KEYWORD_CATEGORY_MAP = [
  { keywords: ['zomato', 'swiggy', 'grocery', 'bigbasket', 'blinkit', 'restaurant', 'coffee', 'cafe', 'food', 'tiffin'], category: 'Food' },
  { keywords: ['uber', 'ola', 'metro', 'irctc', 'flight', 'fuel', 'petrol', 'cab', 'bus', 'travel'], category: 'Travel' },
  { keywords: ['amazon', 'flipkart', 'myntra', 'apparel', 'mall', 'store', 'shopping', 'electronics'], category: 'Shopping' },
  { keywords: ['udemy', 'coursera', 'book', 'tuition', 'course', 'exam', 'college', 'education'], category: 'Education' },
  { keywords: ['rent', 'landlord', 'apartment', 'lease', 'pg'], category: 'Rent' },
  { keywords: ['electricity', 'water', 'airtel', 'jio', 'broadband', 'recharge', 'bill', 'gas'], category: 'Bills' },
  { keywords: ['pharmacy', 'apollo', 'hospital', 'clinic', 'medplus', 'health', 'doctor'], category: 'Healthcare' },
  { keywords: ['netflix', 'spotify', 'pvr', 'inox', 'movie', 'game', 'concert'], category: 'Entertainment' },
  { keywords: ['sip', 'mutual fund', 'ppf', 'fd', 'rd', 'zerodha', 'groww', 'savings'], category: 'Savings' },
];

function inferCategory(description = '') {
  const lower = description.toLowerCase();
  for (const rule of KEYWORD_CATEGORY_MAP) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return rule.category;
    }
  }
  return 'Other';
}

function checkDuplicate(candidate, existingTransactions) {
  const match = existingTransactions.find(
    (tx) =>
      tx.date === candidate.date &&
      Math.abs(Number(tx.amount) - Number(candidate.amount)) < 1 &&
      tx.type === candidate.type
  );
  if (!match) return { isDuplicate: false, duplicateReason: '' };
  return {
    isDuplicate: true,
    duplicateReason: `Matches existing "${match.title}" (${match.category}) on ${match.date}`,
  };
}

/**
 * Parses an uploaded CSV file or creates a structured extraction preview for PDF bank statements.
 */
export const documentService = {
  async analyzeUploadedFile(file, existingTransactions = []) {
    if (USE_LIVE_DOC_BACKEND) {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await apiClient.post('/documents/analyze', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return data;
    }

    await new Promise((r) => setTimeout(r, 750));

    const ext = file.name.split('.').pop()?.toLowerCase();
    const sizeLabel =
      file.size > 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;

    let rawItems = [];

    if (ext === 'csv') {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      // Parse CSV skipping header if present
      const startIndex = lines[0]?.toLowerCase().includes('date') || lines[0]?.toLowerCase().includes('amount') ? 1 : 0;
      rawItems = lines.slice(startIndex, startIndex + 25).map((line, idx) => {
        const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        const dateVal = /^\d{4}-\d{2}-\d{2}$/.test(cols[0]) ? cols[0] : '2026-12-07';
        const title = cols[1] || `CSV Statement Entry #${idx + 1}`;
        const rawCategory = EXPENSE_CATEGORIES.includes(cols[2]) ? cols[2] : inferCategory(title);
        const typeVal = cols[3]?.toLowerCase() === 'income' ? 'income' : 'expense';
        const amountVal = Math.abs(parseFloat(cols[4] || cols[2] || '500')) || 500;
        return {
          date: dateVal,
          title,
          category: rawCategory,
          type: typeVal,
          amount: Math.round(amountVal),
          confidence: 0.95,
        };
      });
    }

    // Fallback or PDF statement simulation
    if (rawItems.length === 0) {
      rawItems = [
        { date: '2026-12-08', title: 'Swiggy Instamart Order', category: 'Food', type: 'expense', amount: 640, confidence: 0.96 },
        { date: '2026-12-06', title: 'Winter Apparel & Footwear', category: 'Shopping', type: 'expense', amount: 3200, confidence: 0.97 },
        { date: '2026-12-09', title: 'Bescom Electricity Bill', category: 'Bills', type: 'expense', amount: 980, confidence: 0.93 },
        { date: '2026-12-10', title: 'Uber Airport Transfer', category: 'Travel', type: 'expense', amount: 780, confidence: 0.91 },
        { date: '2026-12-10', title: 'Dividend Credit — Index ETF', category: 'Other', type: 'income', amount: 1250, confidence: 0.94 },
      ];
    }

    const extractedTransactions = rawItems.map((item, index) => {
      const dup = checkDuplicate(item, existingTransactions);
      return {
        id: `ext_${Date.now()}_${index}`,
        ...item,
        selected: !dup.isDuplicate,
        isDuplicate: dup.isDuplicate,
        duplicateReason: dup.duplicateReason,
      };
    });

    const totalDebit = extractedTransactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const dupCount = extractedTransactions.filter((t) => t.isDuplicate).length;

    return {
      id: `doc_${Date.now()}`,
      fileName: file.name,
      fileType: ext === 'csv' ? 'CSV' : 'PDF',
      fileSize: sizeLabel,
      uploadedAt: new Date().toLocaleString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      status: 'Processed',
      summary: `Extracted ${extractedTransactions.length} entries (${totalDebit.toLocaleString('en-IN')} INR debits). ${
        dupCount > 0 ? `${dupCount} potential duplicate(s) flagged for review.` : 'No duplicates detected.'
      }`,
      extractedTransactions,
    };
  },
};
