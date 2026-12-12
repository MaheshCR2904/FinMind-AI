export const INCOME_CATEGORIES = [
  'Salary',
  'Freelancing',
  'Freelance Income',
  'Business',
  'Investments',
  'Other Income',
  'Other',
];

export const EXPENSE_CATEGORIES = [
  'Food',
  'Food and Dining',
  'Groceries',
  'Transportation',
  'Travel',
  'Shopping',
  'Education',
  'Rent',
  'Housing',
  'Bills',
  'Bills and Utilities',
  'Subscriptions',
  'Healthcare',
  'Entertainment',
  'Savings',
  'Other Expenses',
  'Other',
];

export const TRANSFER_CATEGORIES = ['Transfers'];

export const CATEGORY_COLORS = {
  Salary: '#167D5A',
  Freelancing: '#0EA5E9',
  'Freelance Income': '#0EA5E9',
  Business: '#6366F1',
  Investments: '#10B981',
  'Other Income': '#64748B',
  Food: '#167D5A',
  'Food and Dining': '#167D5A',
  Groceries: '#059669',
  Transportation: '#0284C7',
  Travel: '#0EA5E9',
  Shopping: '#F59E0B',
  Education: '#6366F1',
  Rent: '#172B25',
  Housing: '#172B25',
  Bills: '#8B5CF6',
  'Bills and Utilities': '#8B5CF6',
  Subscriptions: '#A855F7',
  Healthcare: '#EF4444',
  Entertainment: '#EC4899',
  Savings: '#10B981',
  Transfers: '#64748B',
  'Other Expenses': '#64748B',
  Other: '#64748B',
};

export const ESSENTIAL_CATEGORIES = new Set(['Rent', 'Food', 'Bills', 'Healthcare', 'Education']);

/**
 * Computes monthly income, expenses, balance, and category breakdown for a target YYYY-MM month.
 * Note: 'Savings' transfers in expense list are tracked separately if needed, or treated as savings allocations.
 * Here expense transactions (excluding type === 'income') sum to total expenses, and savingsGoal/allocation are cleanly separated.
 */
export function calculateMonthlySummary(transactions, targetMonth = '2026-12') {
  const monthTx = transactions.filter((t) => t.date.startsWith(targetMonth));
  const income = monthTx
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const expensesList = monthTx.filter((t) => t.type === 'expense');
  const totalExpenses = expensesList.reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const categoryTotals = {};
  for (const cat of EXPENSE_CATEGORIES) {
    categoryTotals[cat] = 0;
  }
  for (const t of expensesList) {
    const cat = categoryTotals[t.category] !== undefined ? t.category : 'Other';
    categoryTotals[cat] += Number(t.amount || 0);
  }

  const availableBalance = income - totalExpenses;
  const savingsRate = income > 0 ? Math.round((availableBalance / income) * 100) : 0;

  return {
    month: targetMonth,
    income,
    totalExpenses,
    availableBalance,
    savingsRate,
    categoryTotals,
    transactionCount: monthTx.length,
  };
}

/**
 * Computes multi-month series for charts and trend analysis.
 */
export function buildMonthlyTrendSeries(transactions, monthsList) {
  return monthsList.map((m) => {
    const summary = calculateMonthlySummary(transactions, m.key);
    return {
      monthKey: m.key,
      month: m.label,
      income: summary.income,
      expenses: summary.totalExpenses,
      savings: Math.max(0, summary.availableBalance),
      categoryTotals: summary.categoryTotals,
    };
  });
}

/**
 * Deterministic AI Budget Generator based on income, fixed/variable costs, goal, and priorities.
 */
export function generateDeterministicBudget({
  monthlyIncome,
  fixedExpenses,
  variableExpenses,
  savingsGoal,
  priorities = [],
  actualCategoryTotals = {},
}) {
  const income = Math.max(1000, Number(monthlyIncome) || 30000);
  const fixed = Math.max(0, Number(fixedExpenses) || 0);
  const goal = Math.max(0, Number(savingsGoal) || 0);
  const remainingAfterFixedAndGoal = Math.max(0, income - fixed - goal);

  const prioritySet = new Set(priorities);

  // Base weights for variable categories
  const weights = {
    Rent: 0, // handled in fixed
    Bills: 0, // handled in fixed
    Food: prioritySet.has('Nutrition & Dining') ? 0.30 : 0.26,
    Travel: prioritySet.has('Commute & Travel') ? 0.18 : 0.15,
    Education: prioritySet.has('Upskilling & Education') ? 0.25 : 0.18,
    Shopping: prioritySet.has('Debt / Minimal Shopping') ? 0.12 : 0.20,
    Healthcare: prioritySet.has('Health & Wellness') ? 0.12 : 0.08,
    Entertainment: 0.07,
    Other: 0.06,
  };

  const weightSum = Object.values(weights).reduce((a, b) => a + b, 0) || 1;

  // Split fixed between Rent (75%) and Bills (25%) if fixed > 0
  const rentAlloc = Math.round(fixed * 0.78);
  const billsAlloc = fixed - rentAlloc;

  const allocations = [
    { category: 'Rent', recommended: rentAlloc, actual: actualCategoryTotals.Rent || 0, type: 'Fixed' },
    { category: 'Bills', recommended: billsAlloc, actual: actualCategoryTotals.Bills || 0, type: 'Fixed' },
    {
      category: 'Food',
      recommended: Math.round((weights.Food / weightSum) * remainingAfterFixedAndGoal),
      actual: actualCategoryTotals.Food || 0,
      type: 'Essential',
    },
    {
      category: 'Education',
      recommended: Math.round((weights.Education / weightSum) * remainingAfterFixedAndGoal),
      actual: actualCategoryTotals.Education || 0,
      type: 'Growth',
    },
    {
      category: 'Travel',
      recommended: Math.round((weights.Travel / weightSum) * remainingAfterFixedAndGoal),
      actual: actualCategoryTotals.Travel || 0,
      type: 'Variable',
    },
    {
      category: 'Shopping',
      recommended: Math.round((weights.Shopping / weightSum) * remainingAfterFixedAndGoal),
      actual: actualCategoryTotals.Shopping || 0,
      type: 'Discretionary',
    },
    {
      category: 'Healthcare',
      recommended: Math.round((weights.Healthcare / weightSum) * remainingAfterFixedAndGoal),
      actual: actualCategoryTotals.Healthcare || 0,
      type: 'Essential',
    },
    {
      category: 'Entertainment',
      recommended: Math.round((weights.Entertainment / weightSum) * remainingAfterFixedAndGoal),
      actual: actualCategoryTotals.Entertainment || 0,
      type: 'Discretionary',
    },
    {
      category: 'Other',
      recommended: Math.round((weights.Other / weightSum) * remainingAfterFixedAndGoal),
      actual: actualCategoryTotals.Other || 0,
      type: 'Buffer',
    },
  ].filter((item) => item.recommended > 0 || item.actual > 0);

  const totalAllocatedExpenses = allocations.reduce((s, a) => s + a.recommended, 0);
  const feasibilityGap = income - totalAllocatedExpenses - goal;
  const variableEstimateMismatch = Math.abs(
    (totalAllocatedExpenses - fixed) - (Number(variableExpenses) || 0)
  );

  return {
    allocations,
    totalAllocatedExpenses,
    savingsTarget: goal,
    unallocatedBuffer: feasibilityGap,
    isFeasible: totalAllocatedExpenses + goal <= income,
    variableEstimateMismatch,
  };
}

/**
 * Deterministic Financial Digital Twin calculator.
 * Strictly separates:
 * 1) Existing Savings (stock / net accumulated reserves)
 * 2) Monthly Savings Allocation (flow from monthly income)
 * 3) Unallocated Cash (remaining monthly surplus after expenses & savings allocation)
 */
export function calculateDigitalTwinState(profile) {
  const monthlyIncome = Math.max(0, Number(profile.monthlyIncome) || 0);
  const essentialExpenses = Math.max(0, Number(profile.essentialExpenses) || 0);
  const discretionaryExpenses = Math.max(0, Number(profile.discretionaryExpenses) || 0);
  const financialCommitments = Math.max(0, Number(profile.financialCommitments) || 0);
  const monthlySavingsAllocation = Math.max(0, Number(profile.monthlySavingsAllocation) || 0);
  const savingsGoalTarget = Math.max(0, Number(profile.savingsGoalTarget) || 0);
  const existingSavings = Math.max(0, Number(profile.existingSavings) || 0);

  const totalMonthlyOutflow = essentialExpenses + discretionaryExpenses + financialCommitments;
  const availableMonthlyBalance = monthlyIncome - totalMonthlyOutflow;
  const unallocatedCash = availableMonthlyBalance - monthlySavingsAllocation;
  const projectedAnnualSavings = existingSavings + monthlySavingsAllocation * 12;
  const emergencyRunwayMonths =
    totalMonthlyOutflow > 0 ? Number((existingSavings / totalMonthlyOutflow).toFixed(1)) : 0;
  const goalAttainmentPct =
    savingsGoalTarget > 0 ? Math.min(100, Math.round((monthlySavingsAllocation / savingsGoalTarget) * 100)) : 100;

  let healthScore = 70;
  if (monthlyIncome > 0) {
    const expenseRatio = totalMonthlyOutflow / monthlyIncome;
    const savingsRatio = monthlySavingsAllocation / monthlyIncome;
    healthScore = Math.round(
      Math.max(25, Math.min(98, 55 + savingsRatio * 100 - Math.max(0, expenseRatio - 0.65) * 60 + Math.min(15, emergencyRunwayMonths * 2)))
    );
  }

  return {
    monthlyIncome,
    essentialExpenses,
    discretionaryExpenses,
    financialCommitments,
    totalMonthlyOutflow,
    availableMonthlyBalance,
    monthlySavingsAllocation,
    unallocatedCash,
    existingSavings,
    savingsGoalTarget,
    projectedAnnualSavings,
    emergencyRunwayMonths,
    goalAttainmentPct,
    healthScore,
  };
}

/**
 * Deterministic What-If Financial Simulator.
 */
export function runWhatIfSimulation(baseline, params) {
  const baseIncome = Number(baseline.income) || 30000;
  const baseExpenses = Number(baseline.expenses) || 18000;
  const baseSavingsTarget = Number(baseline.savingsTarget) || 5000;
  const baseBalance = baseIncome - baseExpenses;

  const simIncome = Number(params.monthlyIncome) || 0;
  const simRent = Number(params.rent) || 0;
  const simFood = Number(params.food) || 0;
  const simTravel = Number(params.travel) || 0;
  const simShopping = Number(params.shopping) || 0;
  const simAdditional = Number(params.additionalCommitments) || 0;
  const simOtherFixed = Number(params.otherExpenses) || 0;
  const simSavingsTarget = Number(params.savingsTarget) || 0;
  const majorPurchase = Number(params.majorPurchase) || 0;
  const majorPurchaseMonths = Math.max(1, Number(params.majorPurchaseMonths) || 12);

  const monthlyMajorPurchaseImpact = majorPurchase > 0 ? Math.round(majorPurchase / majorPurchaseMonths) : 0;
  const simExpenses = simRent + simFood + simTravel + simShopping + simAdditional + simOtherFixed;
  const simBalanceBeforePurchase = simIncome - simExpenses;
  const simNetMonthlyBalance = simBalanceBeforePurchase - monthlyMajorPurchaseImpact;
  const simProjectedSavings12M = simNetMonthlyBalance * 12;
  const baseProjectedSavings12M = baseBalance * 12;

  const monthlyDelta = simNetMonthlyBalance - baseBalance;
  const savingsGoalMet = simNetMonthlyBalance >= simSavingsTarget;
  const savingsGap = simNetMonthlyBalance - simSavingsTarget;

  // Build 12-month cumulative projection comparing Baseline vs Simulated
  const projectionSeries = Array.from({ length: 12 }, (_, idx) => {
    const monthNum = idx + 1;
    const baseCumulative = Math.max(0, baseBalance * monthNum);
    const simCumulative = simBalanceBeforePurchase * monthNum - (monthNum === 1 ? majorPurchase : majorPurchase);
    return {
      month: `M${monthNum}`,
      baselineSavings: baseCumulative,
      simulatedSavings: simCumulative,
    };
  });

  return {
    baseline: {
      income: baseIncome,
      expenses: baseExpenses,
      monthlyBalance: baseBalance,
      savingsTarget: baseSavingsTarget,
      projected12M: baseProjectedSavings12M,
    },
    simulated: {
      income: simIncome,
      expenses: simExpenses,
      monthlyMajorPurchaseImpact,
      monthlyBalance: simNetMonthlyBalance,
      balanceBeforePurchase: simBalanceBeforePurchase,
      savingsTarget: simSavingsTarget,
      projected12M: simProjectedSavings12M,
    },
    monthlyDelta,
    savingsGoalMet,
    savingsGap,
    majorPurchase,
    majorPurchaseMonths,
    projectionSeries,
  };
}

/**
 * Deterministic Expense Forecast (weighted moving average + trend slope).
 */
export function calculateExpenseForecast(trendSeries) {
  if (!trendSeries || trendSeries.length === 0) {
    return {
      predictedNextMonth: 0,
      rangeLow: 0,
      rangeHigh: 0,
      estimatedSavings: 0,
      categoryForecasts: [],
      chartSeries: [],
    };
  }

  const n = trendSeries.length;
  // Weighted moving average giving higher weight to recent months
  let weightTotal = 0;
  let weightedExpense = 0;
  let weightedIncome = 0;

  trendSeries.forEach((m, idx) => {
    const w = idx + 1;
    weightTotal += w;
    weightedExpense += m.expenses * w;
    weightedIncome += m.income * w;
  });

  const avgExpense = weightedExpense / weightTotal;
  const lastExpense = trendSeries[n - 1].expenses;
  const prevExpense = n > 1 ? trendSeries[n - 2].expenses : lastExpense;
  const momentum = (lastExpense - prevExpense) * 0.25;

  const predictedNextMonth = Math.round(avgExpense + momentum);
  const rangeLow = Math.round(predictedNextMonth * 0.93);
  const rangeHigh = Math.round(predictedNextMonth * 1.07);
  const avgIncome = Math.round(weightedIncome / weightTotal);
  const estimatedSavings = Math.max(0, avgIncome - predictedNextMonth);

  // Category-level forecast
  const categories = Object.keys(trendSeries[n - 1].categoryTotals || {});
  const categoryForecasts = categories
    .map((cat) => {
      let cw = 0;
      let sum = 0;
      trendSeries.forEach((m, idx) => {
        const w = idx + 1;
        cw += w;
        sum += (m.categoryTotals?.[cat] || 0) * w;
      });
      const current = trendSeries[n - 1].categoryTotals?.[cat] || 0;
      const forecast = Math.round(sum / cw);
      const changePct = current > 0 ? Math.round(((forecast - current) / current) * 100) : 0;
      return {
        category: cat,
        current,
        forecast,
        low: Math.round(forecast * 0.9),
        high: Math.round(forecast * 1.1),
        changePct,
      };
    })
    .filter((c) => c.current > 0 || c.forecast > 0)
    .sort((a, b) => b.forecast - a.forecast);

  const chartSeries = [
    ...trendSeries.map((m) => ({
      month: m.month,
      actual: m.expenses,
      forecast: null,
      range: null,
    })),
    {
      month: 'Jan (Est.)',
      actual: null,
      forecast: predictedNextMonth,
      range: [rangeLow, rangeHigh],
      rangeLow,
      rangeHigh,
    },
  ];

  return {
    predictedNextMonth,
    rangeLow,
    rangeHigh,
    avgIncome,
    estimatedSavings,
    categoryForecasts,
    chartSeries,
  };
}
