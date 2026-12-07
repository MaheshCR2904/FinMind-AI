import { describe, expect, it } from 'vitest';
import {
  INITIAL_DIGITAL_TWIN_PROFILE,
  INITIAL_TRANSACTIONS,
  MONTHS_TIMELINE,
} from '../data/mockData';
import {
  buildMonthlyTrendSeries,
  calculateDigitalTwinState,
  calculateExpenseForecast,
  calculateMonthlySummary,
  generateDeterministicBudget,
  runWhatIfSimulation,
} from '../utils/financialCalculations';

describe('Financial Calculations Engine', () => {
  it('computes December 2026 monthly summary accurately', () => {
    const dec = calculateMonthlySummary(INITIAL_TRANSACTIONS, '2026-12');
    expect(dec.income).toBe(30000);
    expect(dec.totalExpenses).toBe(18000);
    expect(dec.availableBalance).toBe(12000);
    expect(dec.savingsRate).toBe(40);
    expect(dec.categoryTotals).toMatchObject({
      Food: 3000,
      Travel: 2000,
      Shopping: 4500,
      Education: 3000,
      Rent: 4000,
      Other: 1500,
    });
  });

  it('builds a 6-month trend series from July to December 2026', () => {
    const series = buildMonthlyTrendSeries(INITIAL_TRANSACTIONS, MONTHS_TIMELINE);
    expect(series).toHaveLength(6);
    expect(series[0].month).toBe('Jul');
    expect(series[5].month).toBe('Dec');
    expect(series[5].income).toBe(30000);
    expect(series[5].expenses).toBe(18000);
  });

  it('generates an editable deterministic budget respecting fixed costs and savings goal', () => {
    const dec = calculateMonthlySummary(INITIAL_TRANSACTIONS, '2026-12');
    const budget = generateDeterministicBudget({
      monthlyIncome: 30000,
      fixedExpenses: 4000,
      variableExpenses: 14000,
      savingsGoal: 8000,
      priorities: ['Upskilling & Education'],
      actualCategoryTotals: dec.categoryTotals,
    });

    expect(budget.isFeasible).toBe(true);
    expect(budget.savingsTarget).toBe(8000);
    expect(budget.totalAllocatedExpenses + budget.savingsTarget).toBeLessThanOrEqual(30000 + 10);
    expect(budget.allocations.length).toBeGreaterThan(4);
  });

  it('strictly separates existing savings from monthly cash flow in Digital Twin without double-counting', () => {
    const twin = calculateDigitalTwinState(INITIAL_DIGITAL_TWIN_PROFILE);
    expect(twin.monthlyIncome).toBe(30000);
    expect(twin.totalMonthlyOutflow).toBe(18000);
    expect(twin.availableMonthlyBalance).toBe(12000);
    expect(twin.monthlySavingsAllocation).toBe(5000);
    expect(twin.unallocatedCash).toBe(7000);
    expect(twin.existingSavings).toBe(42000);

    // Cash flow conservation: outflows + monthly savings allocation + unallocated cash === monthlyIncome
    expect(
      twin.totalMonthlyOutflow + twin.monthlySavingsAllocation + twin.unallocatedCash
    ).toBe(twin.monthlyIncome);
    expect(twin.projectedAnnualSavings).toBe(42000 + 5000 * 12);
    expect(twin.emergencyRunwayMonths).toBeCloseTo(2.3, 1);
  });

  it('simulates What-If scenarios deterministically (salary dip, rent hike, laptop purchase)', () => {
    const baseline = { income: 30000, expenses: 18000, savingsTarget: 8000 };

    // Scenario 1: Rent +2000
    const rentHike = runWhatIfSimulation(baseline, {
      monthlyIncome: 30000,
      rent: 6000,
      food: 3000,
      travel: 2000,
      shopping: 4500,
      additionalCommitments: 0,
      otherExpenses: 4500,
      savingsTarget: 8000,
      majorPurchase: 0,
      majorPurchaseMonths: 12,
    });
    expect(rentHike.simulated.monthlyBalance).toBe(10000);
    expect(rentHike.monthlyDelta).toBe(-2000);
    expect(rentHike.savingsGoalMet).toBe(true);

    // Scenario 2: Salary -20% (24,000) + Laptop 60,000 over 12 months (5,000/mo)
    const stressTest = runWhatIfSimulation(baseline, {
      monthlyIncome: 24000,
      rent: 4000,
      food: 3000,
      travel: 2000,
      shopping: 4500,
      additionalCommitments: 0,
      otherExpenses: 4500,
      savingsTarget: 8000,
      majorPurchase: 60000,
      majorPurchaseMonths: 12,
    });
    expect(stressTest.simulated.monthlyMajorPurchaseImpact).toBe(5000);
    expect(stressTest.simulated.monthlyBalance).toBe(1000);
    expect(stressTest.savingsGoalMet).toBe(false);
    expect(stressTest.projectionSeries).toHaveLength(12);
  });

  it('calculates expense forecast with prediction range and category forecasts', () => {
    const series = buildMonthlyTrendSeries(INITIAL_TRANSACTIONS, MONTHS_TIMELINE);
    const forecast = calculateExpenseForecast(series);

    expect(forecast.predictedNextMonth).toBeGreaterThan(15000);
    expect(forecast.rangeLow).toBeLessThan(forecast.predictedNextMonth);
    expect(forecast.rangeHigh).toBeGreaterThan(forecast.predictedNextMonth);
    expect(forecast.chartSeries).toHaveLength(7); // 6 historical + 1 forecast
    expect(forecast.categoryForecasts.length).toBeGreaterThan(0);
  });
});
