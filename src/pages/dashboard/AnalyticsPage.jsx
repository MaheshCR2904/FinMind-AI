import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, Filter, PieChart as PieIcon, RefreshCw, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { analyticsService } from '../../services/analyticsService';
import { USE_LIVE_BACKEND } from '../../services/apiClient';
import { CATEGORY_COLORS, EXPENSE_CATEGORIES } from '../../utils/financialCalculations';
import LoadingSkeleton from '../../components/common/LoadingSkeleton';

export default function AnalyticsPage() {
  const {
    transactions,
    currentSummary,
    overallTotals,
    financialProfile,
    savingsGoalsSummary,
    savingsGoal,
    trendSeries,
    formatMoney,
    theme,
  } = useApp();

  const [granularity, setGranularity] = useState('monthly');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [category, setCategory] = useState('All');

  const [overview, setOverview] = useState(null);
  const [seriesData, setSeriesData] = useState({ series: [], savings_growth: [] });
  const [categoriesData, setCategoriesData] = useState({ expense_categories: [], income_categories: [] });
  const [trendsData, setTrendsData] = useState({ daily_trends: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAnalytics = async () => {
    if (!USE_LIVE_BACKEND) return;
    if (startDate && endDate && startDate > endDate) {
      setError('Start date cannot be after end date.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const filters = { granularity, start_date: startDate, end_date: endDate, category };
      const [ov, incExp, cats, tr] = await Promise.all([
        analyticsService.fetchOverview(filters),
        analyticsService.fetchIncomeExpenses(filters),
        analyticsService.fetchCategories(filters),
        analyticsService.fetchTrends(filters),
      ]);
      if (ov) setOverview(ov);
      if (incExp) setSeriesData(incExp);
      if (cats) setCategoriesData(cats);
      if (tr) setTrendsData(tr);
    } catch (err) {
      setError(err.message || 'Could not load analytics data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [granularity, startDate, endDate, category, transactions.length]);

  // Offline / prototype fallback derived directly from AppContext transactions
  const offlineFallback = useMemo(() => {
    const filtered = transactions.filter((t) => {
      if (startDate && t.date < startDate) return false;
      if (endDate && t.date > endDate) return false;
      if (category !== 'All' && t.category !== category) return false;
      return true;
    });
    const inc = filtered.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0);
    const exp = filtered.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount || 0), 0);
    const catMap = {};
    filtered
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        catMap[t.category] = (catMap[t.category] || 0) + Number(t.amount || 0);
      });
    const expCats = Object.entries(catMap)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, amt]) => ({
        category: cat,
        actual: amt,
        budget: Math.round((financialProfile?.monthly_budget || 18000) * (amt / Math.max(1, exp))),
        share_pct: exp > 0 ? Math.round((amt / exp) * 1000) / 10 : 0,
      }));
    const dailyMap = {};
    filtered.forEach((t) => {
      if (!dailyMap[t.date]) dailyMap[t.date] = { date: t.date, expenses: 0, income: 0 };
      if (t.type === 'expense') dailyMap[t.date].expenses += Number(t.amount || 0);
      else dailyMap[t.date].income += Number(t.amount || 0);
    });
    const daily = Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date));
    let running = 0;
    const growth = trendSeries.map((m) => {
      running += m.savings;
      return { period: m.label, label: m.label, monthly_savings: m.savings, cumulative_savings: running };
    });
    return {
      overview: {
        has_data: filtered.length > 0,
        total_income: inc || overallTotals.totalIncome,
        total_expenses: exp || overallTotals.totalExpenses,
        net_savings: (inc || overallTotals.totalIncome) - (exp || overallTotals.totalExpenses),
        savings_rate_pct: currentSummary.savingsRate,
        average_daily_spending: Math.round((exp || currentSummary.totalExpenses) / 30),
        average_monthly_spending: Math.round(exp || currentSummary.totalExpenses),
        highest_spending_category: expCats[0] ? { category: expCats[0].category, amount: expCats[0].actual, share_pct: expCats[0].share_pct } : null,
        budget_utilization_pct: financialProfile?.monthly_budget > 0 ? Math.round((exp / financialProfile.monthly_budget) * 100) : null,
        savings_goal_completion_pct: savingsGoalsSummary?.overall_progress_pct ?? Math.round((savingsGoal.monthlyAllocated / Math.max(1, savingsGoal.monthlyTarget)) * 100),
        income_sources: [{ category: 'Salary', amount: inc || currentSummary.income, share_pct: 100 }],
      },
      series: trendSeries.map((m) => ({ period: m.label, label: m.label, income: m.income, expenses: m.expenses, net_savings: m.savings })),
      growth,
      expCats,
      daily,
    };
  }, [transactions, startDate, endDate, category, financialProfile, trendSeries, overallTotals, currentSummary, savingsGoalsSummary, savingsGoal]);

  const activeOverview = USE_LIVE_BACKEND && overview ? overview : offlineFallback.overview;
  const activeSeries = USE_LIVE_BACKEND && overview ? seriesData.series : offlineFallback.series;
  const activeGrowth = USE_LIVE_BACKEND && overview ? seriesData.savings_growth : offlineFallback.growth;
  const activeCategories = USE_LIVE_BACKEND && overview ? categoriesData.expense_categories : offlineFallback.expCats;
  const activeDaily = USE_LIVE_BACKEND && overview ? trendsData.daily_trends : offlineFallback.daily;

  const gridStroke = theme === 'dark' ? '#1E293B' : '#EEF2F0';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
            Advanced Financial Analytics
          </h2>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            Multi-period cash flow, category distribution, budget utilization, and daily spending trends.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 hover:border-[#167D5A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#167D5A] ${loading ? 'animate-spin' : ''}`} />
          Refresh Analytics
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#172B25] dark:text-slate-200">
          <Filter className="w-3.5 h-3.5 text-[#167D5A]" />
          <span>View & Date Range</span>
        </div>

        <select
          value={granularity}
          onChange={(e) => setGranularity(e.target.value)}
          aria-label="Analytics granularity"
          className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs focus:outline-none focus:border-[#167D5A]"
        >
          <option value="weekly">Weekly View</option>
          <option value="monthly">Monthly View</option>
          <option value="yearly">Yearly View</option>
        </select>

        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          aria-label="Analytics start date"
          className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs focus:outline-none focus:border-[#167D5A]"
        />

        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          aria-label="Analytics end date"
          className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs focus:outline-none focus:border-[#167D5A]"
        />

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Analytics category filter"
          className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs focus:outline-none focus:border-[#167D5A]"
        >
          <option value="All">All Categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && !overview ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          {/* 8 Core KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Income', val: formatMoney(activeOverview.total_income), sub: `${activeOverview.income_sources?.length || 0} income source(s)` },
              { label: 'Total Expenses', val: formatMoney(activeOverview.total_expenses), sub: `Avg monthly: ${formatMoney(activeOverview.average_monthly_spending)}` },
              { label: 'Net Savings', val: formatMoney(activeOverview.net_savings), sub: `Savings rate: ${activeOverview.savings_rate_pct}%`, highlight: true },
              { label: 'Avg Daily Spending', val: formatMoney(activeOverview.average_daily_spending), sub: activeOverview.highest_spending_category ? `Top: ${activeOverview.highest_spending_category.category}` : 'No expenses yet' },
              { label: 'Monthly Budget Utilization', val: activeOverview.budget_utilization_pct !== null ? `${activeOverview.budget_utilization_pct}%` : 'Not Set', sub: activeOverview.monthly_budget > 0 ? `Cap: ${formatMoney(activeOverview.monthly_budget)}` : 'Configure in Settings' },
              { label: 'Savings Goal Completion', val: `${activeOverview.savings_goal_completion_pct}%`, sub: 'Across active & completed goals' },
              { label: 'Highest Category Spend', val: activeOverview.highest_spending_category ? formatMoney(activeOverview.highest_spending_category.amount) : formatMoney(0), sub: activeOverview.highest_spending_category ? `${activeOverview.highest_spending_category.category} (${activeOverview.highest_spending_category.share_pct}%)` : 'No categories' },
              { label: 'Income Sources', val: `${activeOverview.income_sources?.length || 0}`, sub: activeOverview.income_sources?.[0] ? `Primary: ${activeOverview.income_sources[0].category}` : 'None logged' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 shadow-[0_2px_12px_rgba(23,43,37,0.03)]"
              >
                <p className="text-xs text-[#64748B]">{kpi.label}</p>
                <p className={`font-display font-bold text-xl mt-1 ${kpi.highlight ? 'text-[#167D5A] dark:text-emerald-400' : 'text-[#172B25] dark:text-white'}`}>
                  {kpi.val}
                </p>
                <p className="text-[11px] text-[#64748B] mt-0.5">{kpi.sub}</p>
              </div>
            ))}
          </div>

          {/* Row 1: Income vs Expenses + Monthly Savings & Growth */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5">
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                Income vs Expenses ({granularity})
              </h3>
              <p className="text-xs text-[#64748B] mb-4">Cash inflow compared with verified expenditure</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => formatMoney(v, { compact: true })} />
                    <Tooltip formatter={(v) => formatMoney(v)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="income" name="Income" fill="#167D5A" radius={[6, 6, 0, 0]} maxBarSize={24} />
                    <Bar dataKey="expenses" name="Expenses" fill="#172B25" radius={[6, 6, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5">
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                Savings Trends & Cumulative Growth
              </h3>
              <p className="text-xs text-[#64748B] mb-4">Period net savings and cumulative balance growth</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={activeGrowth}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => formatMoney(v, { compact: true })} />
                    <Tooltip formatter={(v) => formatMoney(v)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="cumulative_savings" name="Cumulative Savings" stroke="#167D5A" fill="#E4F4EB" strokeWidth={2} />
                    <Area type="monotone" dataKey="monthly_savings" name="Period Savings" stroke="#0EA5E9" fill="#E0F2FE" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Row 2: Category Distribution + Budget vs Actual */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5">
              <div className="flex items-center gap-2 mb-1">
                <PieIcon className="w-4 h-4 text-[#167D5A]" />
                <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                  Category Expense Distribution
                </h3>
              </div>
              <p className="text-xs text-[#64748B] mb-4">Share of spending by category</p>
              <div className="h-64 w-full">
                {activeCategories.length === 0 ? (
                  <p className="py-20 text-center text-xs text-[#64748B]">No expense data in the selected range.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={activeCategories} dataKey="actual" nameKey="category" innerRadius={55} outerRadius={88} paddingAngle={2}>
                        {activeCategories.map((entry) => (
                          <Cell key={entry.category} fill={CATEGORY_COLORS[entry.category] || '#167D5A'} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => formatMoney(v)} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5">
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp className="w-4 h-4 text-[#167D5A]" />
                <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                  Daily Expenditure Trend
                </h3>
              </div>
              <p className="text-xs text-[#64748B] mb-4">Day-by-day recorded expense trajectory</p>
              <div className="h-64 w-full">
                {activeDaily.length === 0 ? (
                  <p className="py-20 text-center text-xs text-[#64748B]">No daily transactions in the selected range.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={activeDaily}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => formatMoney(v, { compact: true })} />
                      <Tooltip formatter={(v) => formatMoney(v)} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Line type="monotone" dataKey="expenses" name="Daily Expenses" stroke="#F59E0B" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Row 3: Budget vs Actual & Income Source Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5">
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                Budget vs Actual Spending
              </h3>
              <p className="text-xs text-[#64748B] mb-4">Actual category outlay vs proportional budget cap</p>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeCategories}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => formatMoney(v, { compact: true })} />
                    <Tooltip formatter={(v) => formatMoney(v)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="budget" name="Budget Share" fill="#94A3B8" radius={[6, 6, 0, 0]} maxBarSize={20} />
                    <Bar dataKey="actual" name="Actual Spend" fill="#167D5A" radius={[6, 6, 0, 0]} maxBarSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#167D5A]" />
                <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                  Income Source Distribution
                </h3>
              </div>
              {(!activeOverview.income_sources || activeOverview.income_sources.length === 0) ? (
                <p className="text-xs text-[#64748B] py-8">No income transactions recorded in this window.</p>
              ) : (
                <div className="space-y-3 pt-2">
                  {activeOverview.income_sources.map((src) => (
                    <div key={src.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#172B25] dark:text-slate-100">{src.category}</span>
                        <span className="font-semibold text-[#167D5A]">
                          {formatMoney(src.amount)} ({src.share_pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F7F9FC] dark:bg-slate-800 overflow-hidden">
                        <div className="h-full rounded-full bg-[#167D5A]" style={{ width: `${Math.min(100, src.share_pct)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
