import { describe, expect, it } from 'vitest';
import { INITIAL_TRANSACTIONS } from '../data/mockData';
import { aiService } from '../services/aiService';
import { documentService } from '../services/documentService';
import {
  digitalTwinService,
  settingsService,
  transactionService,
} from '../services/financeService';
import { calculateMonthlySummary } from '../utils/financialCalculations';

describe('AI & Document Services', () => {
  it('parses uploaded CSV bank statements, infers categories, and detects duplicates', async () => {
    const csvContent = [
      'Date,Title,Category,Type,Amount',
      '2026-12-06,Winter Apparel & Footwear,Shopping,expense,3200',
      '2026-12-09,Swiggy Dinner Bowl,Food,expense,420',
    ].join('\n');

    // Polyfill File.text in jsdom if needed
    const mockFile = {
      name: 'statement_dec.csv',
      size: csvContent.length,
      text: async () => csvContent,
    };

    const result = await documentService.analyzeUploadedFile(mockFile, INITIAL_TRANSACTIONS);
    expect(result.fileType).toBe('CSV');
    expect(result.extractedTransactions).toHaveLength(2);
    expect(result.extractedTransactions[0].isDuplicate).toBe(true);
    expect(result.extractedTransactions[0].selected).toBe(false);
    expect(result.extractedTransactions[1].isDuplicate).toBe(false);
    expect(result.extractedTransactions[1].selected).toBe(true);
  });

  it('generates grounded simulated AI chat replies using verified user summary', async () => {
    const dec = calculateMonthlySummary(INITIAL_TRANSACTIONS, '2026-12');
    const reply = await aiService.generateChatReply({
      prompt: 'How much did I spend this month?',
      summary: dec,
      categoryTotals: dec.categoryTotals,
      savingsGoal: { monthlyTarget: 8000 },
      currency: 'INR',
    });

    expect(reply.source).toBe('simulated-ai');
    expect(reply.content).toContain('₹18,000');
    expect(reply.content).toContain('₹30,000');
  });

  it('isolates newly registered non-demo users with an empty ₹0 workspace', async () => {
    const newUserId = '6b178bb8108e371fc92b903e';
    const txs = await transactionService.list(newUserId);
    const goal = settingsService.getSavingsGoal(newUserId);
    const twin = digitalTwinService.getInitialProfile(newUserId);

    expect(txs).toEqual([]);
    expect(goal.monthlyTarget).toBe(0);
    expect(goal.existingSavings).toBe(0);
    expect(twin.monthlyIncome).toBe(0);
    expect(twin.existingSavings).toBe(0);
  });
});
