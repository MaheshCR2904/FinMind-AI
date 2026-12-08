import apiClient from './apiClient';
import { formatCurrency } from '../utils/formatters';

// Phase 6 GenAI proxy flag (enable once Flask /api/ai/* routes are implemented)
const USE_LIVE_AI_BACKEND = false;

/**
 * AI Service Layer
 * Designed so the Flask backend proxies requests to Gemini / OpenAI without exposing API keys in the browser.
 * In prototype mode (no backend configured), deterministic financial context is synthesized locally
 * and clearly labeled as a Simulated AI Companion response.
 */
export const aiService = {
  async generateChatReply({ prompt, summary, categoryTotals, savingsGoal, currency = 'INR' }) {
    if (USE_LIVE_AI_BACKEND) {
      const { data } = await apiClient.post('/ai/chat', {
        prompt,
        context: { summary, categoryTotals, savingsGoal },
      });
      return { content: data.reply, source: 'live-llm' };
    }

    // Simulate realistic latency
    await new Promise((r) => setTimeout(r, 550));

    const q = prompt.toLowerCase();
    const fmt = (v) => formatCurrency(v, currency);
    const income = summary?.income ?? 30000;
    const expenses = summary?.totalExpenses ?? 18000;
    const balance = summary?.availableBalance ?? 12000;
    const shopping = categoryTotals?.Shopping ?? 4500;
    const food = categoryTotals?.Food ?? 3000;
    const travel = categoryTotals?.Travel ?? 2000;
    const targetGoal = savingsGoal?.monthlyTarget ?? 8000;

    let content = '';

    if (q.includes('spend this month') || q.includes('how much did i spend')) {
      const sorted = Object.entries(categoryTotals || {})
        .filter(([, val]) => val > 0)
        .sort((a, b) => b[1] - a[1]);
      const top = sorted[0];
      content = `In the current month, your total verified spending is ${fmt(expenses)} against an income of ${fmt(income)}, leaving ${fmt(balance)} in available balance. Your largest expense category is ${top ? `${top[0]} (${fmt(top[1])})` : 'Shopping'}, followed by ${sorted[1] ? `${sorted[1][0]} (${fmt(sorted[1][1])})` : 'Rent'}.`;
    } else if (q.includes('save') && (q.includes('5,000') || q.includes('5000') || q.includes('plan'))) {
      const suggestedShopCut = Math.min(shopping, Math.round(shopping * 0.45));
      const suggestedFoodCut = Math.round(food * 0.15);
      content = `You already have ${fmt(balance)} in monthly surplus before discretionary allocations. To consistently lock away ${fmt(5000)} (or push toward your ${fmt(targetGoal)} goal), try:\n• Automate a ${fmt(5000)} SIP transfer on the 2nd of every month.\n• Trim Shopping by ${fmt(suggestedShopCut)} (from ${fmt(shopping)} to ${fmt(shopping - suggestedShopCut)}).\n• Cap dining/coffee extras to save ${fmt(suggestedFoodCut)} in Food.`;
    } else if (q.includes('unnecessarily') || q.includes('reduce') || q.includes('cut')) {
      content = `Reviewing your verified ledger, Shopping (${fmt(shopping)}) increased 18% compared to last month and now accounts for ${Math.round((shopping / Math.max(1, expenses)) * 100)}% of your monthly expenses. Discretionary weekend dining and impulse accessories represent ~${fmt(Math.round(shopping * 0.4 + food * 0.15))} in recoverable cash flow without affecting essentials like Rent or Education.`;
    } else if (q.includes('laptop') || q.includes('60,000') || q.includes('60000') || q.includes('afford')) {
      const monthsNeeded = balance > 0 ? Math.ceil(60000 / Math.max(1, balance - 2000)) : 12;
      content = `Based on your current monthly surplus of ${fmt(balance)}, buying a ${fmt(60000)} laptop outright would exceed one month's cash flow, though your existing savings could cover part of it. If you set aside ${fmt(Math.min(balance, 7500))}/month or use a 12-month no-cost plan (${fmt(5000)}/mo), it stays within your budget—provided you keep Shopping below ${fmt(2500)}/mo.`;
    } else if (q.includes('compare')) {
      content = `Month-over-month comparison: December expenses are ${fmt(expenses)} vs November's ${fmt(17114)} (+5.2%). Essential costs (Rent, Food, Education) stayed stable, while Shopping rose by 18% (${fmt(3814)} → ${fmt(shopping)}).`;
    } else {
      content = `Based on your current financial snapshot (${fmt(income)} income, ${fmt(expenses)} expenses, ${fmt(balance)} available balance), your expense-to-income ratio is ${Math.round((expenses / Math.max(1, income)) * 100)}%. You are on track to meet your ${fmt(targetGoal)} savings goal if you allocate ${fmt(Math.min(balance, targetGoal))} before discretionary spending in Shopping (${fmt(shopping)}) and Travel (${fmt(travel)}).`;
    }

    return {
      content,
      source: 'simulated-ai',
    };
  },

  async explainScenario({ result, currency = 'INR' }) {
    if (USE_LIVE_AI_BACKEND) {
      const { data } = await apiClient.post('/ai/explain-scenario', { result });
      return { explanation: data.explanation, source: 'live-llm' };
    }
    await new Promise((r) => setTimeout(r, 400));
    const fmt = (v) => formatCurrency(v, currency);
    const delta = result.monthlyDelta;
    const status = result.savingsGoalMet
      ? `meets your ${fmt(result.simulated.savingsTarget)} savings target with a ${fmt(result.savingsGap)} cushion`
      : `falls short of your ${fmt(result.simulated.savingsTarget)} savings target by ${fmt(Math.abs(result.savingsGap))}`;

    const purchaseNote =
      result.majorPurchase > 0
        ? ` Factoring in the ${fmt(result.majorPurchase)} purchase amortized over ${result.majorPurchaseMonths} months (${fmt(result.simulated.monthlyMajorPurchaseImpact)}/mo) reduces net monthly cash flow.`
        : '';

    return {
      explanation: `In this simulation, your monthly net balance shifts by ${delta >= 0 ? '+' : ''}${fmt(delta)} (from ${fmt(result.baseline.monthlyBalance)} to ${fmt(result.simulated.monthlyBalance)}/mo). This ${status}.${purchaseNote} Over 12 months, cumulative net surplus is projected at ${fmt(result.simulated.projected12M)} vs ${fmt(result.baseline.projected12M)} under your baseline.`,
      source: 'simulated-ai',
    };
  },

  async explainDigitalTwin({ twin, currency = 'INR' }) {
    if (USE_LIVE_AI_BACKEND) {
      const { data } = await apiClient.post('/ai/explain-twin', { twin });
      return { explanation: data.explanation, source: 'live-llm' };
    }
    const fmt = (v) => formatCurrency(v, currency);
    const totalOutflowPct =
      twin.monthlyIncome > 0 ? Math.round((twin.totalMonthlyOutflow / twin.monthlyIncome) * 100) : 0;

    return {
      explanation: `Your Digital Twin keeps existing reserves (${fmt(twin.existingSavings)}) strictly separate from monthly cash flow. Out of ${fmt(twin.monthlyIncome)} monthly income, ${totalOutflowPct}% (${fmt(twin.totalMonthlyOutflow)}) funds essentials, commitments, and discretionary lifestyle. You allocate ${fmt(twin.monthlySavingsAllocation)} directly to savings, leaving ${fmt(twin.unallocatedCash)} as unallocated buffer. Your existing savings provide a ${twin.emergencyRunwayMonths}-month runway.`,
      source: 'simulated-ai',
    };
  },
};
