import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, GitCompareArrows } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { analyticsService } from '../../services/analyticsService';
import { USE_LIVE_BACKEND } from '../../services/apiClient';
import LoadingSkeleton from '../../components/common/LoadingSkeleton';

export default function ComparisonsPage() {
  const { currentSummary, prevSummary, formatMoney, theme } = useApp();
  const [mode, setMode] = useState('month');
  const [customDates, setCustomDates] = useState({
    current_start: '',
    current_end: '',
    previous_start: '',
    previous_end: '',
  });
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadComparison = async () => {
    if (!USE_LIVE_BACKEND) return;
    if (
      mode === 'custom' &&
      !(customDates.current_start && customDates.current_end && customDates.previous_start && customDates.previous_end)
    ) {
      return;
    }
    setLoading(true);
    setError('');
    try {
      const opts = mode === 'custom' ? { mode, ...customDates } : { mode };
      const res = await analyticsService.fetchComparisons(opts);
      if (res) setComparison(res);
    } catch (err) {
      setError(err.message || 'Could not compute period comparison.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadComparison();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, customDates.current_start, customDates.current_end, customDates.previous_start, customDates.previous_end]);

  const offlineFallback = useMemo(() => {
    const allCats = Array.from(
      new Set([
        ...Object.keys(currentSummary.categoryTotals || {}),
        ...Object.keys(prevSummary.categoryTotals || {}),
      ])
    );
    const rows = allCats.map((category) => {
      const current = currentSummary.categoryTotals?.[category] || 0;
      const previous = prevSummary.categoryTotals?.[category] || 0;
      const abs_diff = current - previous;
      const pct_change = previous > 0 ? Math.round((abs_diff / previous) * 1000) / 10 : null;
      return {
        category,
        current,
        previous,
        abs_diff,
        pct_change,
        direction: abs_diff > 0 ? 'increase' : abs_diff < 0 ? 'decrease' : 'unchanged',
      };
    });
    return {
      current_period: { label: 'Current Month' },
      previous_period: { label: 'Previous Month' },
      incomplete_period: false,
      incomplete_notes: [],
      metrics: {
        income: {
          current: currentSummary.income,
          previous: prevSummary.income,
          abs_diff: currentSummary.income - prevSummary.income,
          pct_change: prevSummary.income > 0 ? Math.round(((currentSummary.income - prevSummary.income) / prevSummary.income) * 1000) / 10 : null,
        },
        expenses: {
          current: currentSummary.totalExpenses,
          previous: prevSummary.totalExpenses,
          abs_diff: currentSummary.totalExpenses - prevSummary.totalExpenses,
          pct_change: prevSummary.totalExpenses > 0 ? Math.round(((currentSummary.totalExpenses - prevSummary.totalExpenses) / prevSummary.totalExpenses) * 1000) / 10 : null,
        },
        net_savings: {
          current: currentSummary.availableBalance,
          previous: prevSummary.availableBalance,
          abs_diff: currentSummary.availableBalance - prevSummary.availableBalance,
          pct_change: prevSummary.availableBalance > 0 ? Math.round(((currentSummary.availableBalance - prevSummary.availableBalance) / prevSummary.availableBalance) * 1000) / 10 : null,
        },
        savings_rate_diff_pts: currentSummary.savingsRate - prevSummary.savingsRate,
      },
      category_comparisons: rows,
    };
  }, [currentSummary, prevSummary]);

  const active = USE_LIVE_BACKEND && comparison ? comparison : offlineFallback;
  const gridStroke = theme === 'dark' ? '#1E293B' : '#EEF2F0';

  const fmtPct = (pct) => {
    if (pct === null || pct === undefined) return 'N/A (no baseline)';
    return `${pct > 0 ? '+' : ''}${pct}%`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
            Financial Comparison Engine
          </h2>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            Compare month-over-month, quarter-over-quarter, year-over-year, or custom date windows.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <GitCompareArrows className="w-4 h-4 text-[#167D5A]" />
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            aria-label="Comparison mode"
            className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none focus:border-[#167D5A]"
          >
            <option value="month">Current Month vs Previous Month</option>
            <option value="quarter">Current Quarter vs Previous Quarter</option>
            <option value="year">Current Year vs Previous Year</option>
            <option value="custom">Custom Date Ranges</option>
          </select>
        </div>
      </div>

      {mode === 'custom' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[#64748B] mb-1">Period A Start</label>
            <input
              type="date"
              value={customDates.current_start}
              onChange={(e) => setCustomDates((d) => ({ ...d, current_start: e.target.value }))}
              className="w-full h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-[#64748B] mb-1">Period A End</label>
            <input
              type="date"
              value={customDates.current_end}
              onChange={(e) => setCustomDates((d) => ({ ...d, current_end: e.target.value }))}
              className="w-full h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-[#64748B] mb-1">Period B (Baseline) Start</label>
            <input
              type="date"
              value={customDates.previous_start}
              onChange={(e) => setCustomDates((d) => ({ ...d, previous_start: e.target.value }))}
              className="w-full h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-[#64748B] mb-1">Period B (Baseline) End</label>
            <input
              type="date"
              value={customDates.previous_end}
              onChange={(e) => setCustomDates((d) => ({ ...d, previous_end: e.target.value }))}
              className="w-full h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800"
            />
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {active.incomplete_period && active.incomplete_notes?.length > 0 && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 p-4 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Incomplete Comparison Period Detected</p>
            <p className="mt-0.5">{active.incomplete_notes.join(' ')}</p>
          </div>
        </div>
      )}

      {loading && !comparison ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          {/* Summary Deltas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { title: 'Income Change', metric: active.metrics.income, goodPositive: true },
              { title: 'Expense Change', metric: active.metrics.expenses, goodPositive: false },
              { title: 'Net Savings Change', metric: active.metrics.net_savings, goodPositive: true },
            ].map(({ title, metric, goodPositive }) => {
              const positive = metric.abs_diff >= 0;
              const isGood = goodPositive ? positive : !positive;
              return (
                <div
                  key={title}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 space-y-1"
                >
                  <p className="text-xs text-[#64748B]">{title}</p>
                  <p className="font-display font-bold text-xl text-[#172B25] dark:text-white">
                    {formatMoney(metric.current)}
                  </p>
                  <p className={`text-xs font-semibold ${isGood ? 'text-[#167D5A]' : 'text-amber-600'}`}>
                    {metric.abs_diff >= 0 ? '+' : ''}
                    {formatMoney(metric.abs_diff)} ({fmtPct(metric.pct_change)})
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    vs {active.previous_period.label}: {formatMoney(metric.previous)}
                  </p>
                </div>
              );
            })}

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 space-y-1">
              <p className="text-xs text-[#64748B]">Savings Rate & Budget Shift</p>
              <p className="font-display font-bold text-xl text-[#167D5A]">
                {active.metrics.savings_rate_diff_pts >= 0 ? '+' : ''}
                {active.metrics.savings_rate_diff_pts} pts
              </p>
              <p className="text-xs text-[#64748B]">
                Budget util:{' '}
                {active.metrics.budget_utilization_curr_pct !== null && active.metrics.budget_utilization_curr_pct !== undefined
                  ? `${active.metrics.budget_utilization_curr_pct}%`
                  : 'N/A'}
              </p>
              <p className="text-[11px] text-[#64748B]">
                Comparing {active.current_period.label} vs {active.previous_period.label}
              </p>
            </div>
          </div>

          {/* Chart & Category Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5">
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                Category Period Comparison
              </h3>
              <p className="text-xs text-[#64748B] mb-4">
                {active.previous_period.label} vs {active.current_period.label}
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={active.category_comparisons || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => formatMoney(v, { compact: true })} />
                    <Tooltip formatter={(v) => formatMoney(v)} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="previous" name={active.previous_period.label} fill="#94A3B8" radius={[6, 6, 0, 0]} maxBarSize={22} />
                    <Bar dataKey="current" name={active.current_period.label} fill="#167D5A" radius={[6, 6, 0, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5EAE7] dark:border-slate-800">
                <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                  Category Increases & Decreases
                </h3>
                <p className="text-xs text-[#64748B]">Absolute difference and percentage shift per category</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5EAE7] dark:border-slate-800 text-[11px] uppercase text-[#64748B]">
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4 text-right">Baseline</th>
                      <th className="py-3 px-4 text-right">Current</th>
                      <th className="py-3 px-4 text-right">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EAE7]/70 dark:divide-slate-800">
                    {(active.category_comparisons || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-[#64748B]">
                          No category expenses recorded in either period.
                        </td>
                      </tr>
                    ) : (
                      active.category_comparisons.map((row) => (
                        <tr key={row.category}>
                          <td className="py-3 px-4 font-semibold">{row.category}</td>
                          <td className="py-3 px-4 text-right text-[#64748B]">{formatMoney(row.previous)}</td>
                          <td className="py-3 px-4 text-right font-semibold">{formatMoney(row.current)}</td>
                          <td
                            className={`py-3 px-4 text-right font-semibold ${
                              row.abs_diff > 0 ? 'text-amber-600' : 'text-[#167D5A]'
                            }`}
                          >
                            {row.abs_diff >= 0 ? '+' : ''}
                            {formatMoney(row.abs_diff)} ({row.pct_change !== null ? `${row.pct_change}%` : 'N/A'})
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
