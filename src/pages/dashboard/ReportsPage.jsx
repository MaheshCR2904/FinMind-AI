import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MONTHS_TIMELINE } from '../../data/mockData';
import { calculateMonthlySummary, CATEGORY_COLORS } from '../../utils/financialCalculations';
import { exportTransactionsToCsv } from '../../utils/formatters';
import ReportCard from '../../components/reports/ReportCard';
import AIInsightCard from '../../components/common/AIInsightCard';

export default function ReportsPage() {
  const { transactions, savingsGoal, formatMoney, user, theme } = useApp();
  const [selectedMonth, setSelectedMonth] = useState('2026-12');

  const currentIdx = MONTHS_TIMELINE.findIndex((m) => m.key === selectedMonth);
  const prevMonthKey = currentIdx > 0 ? MONTHS_TIMELINE[currentIdx - 1].key : '2026-11';

  const reportSummary = useMemo(
    () => calculateMonthlySummary(transactions, selectedMonth),
    [transactions, selectedMonth]
  );
  const prevSummary = useMemo(
    () => calculateMonthlySummary(transactions, prevMonthKey),
    [transactions, prevMonthKey]
  );

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.date.startsWith(selectedMonth)),
    [transactions, selectedMonth]
  );

  const categoryComparison = useMemo(() => {
    const cats = Object.keys(reportSummary.categoryTotals);
    return cats
      .map((cat) => {
        const curr = reportSummary.categoryTotals[cat] || 0;
        const prev = prevSummary.categoryTotals[cat] || 0;
        const diff = curr - prev;
        const pct = prev > 0 ? Math.round((diff / prev) * 100) : curr > 0 ? 100 : 0;
        return { category: cat, current: curr, previous: prev, diff, pct };
      })
      .filter((c) => c.current > 0 || c.previous > 0)
      .sort((a, b) => b.current - a.current);
  }, [reportSummary, prevSummary]);

  const expenseDelta = reportSummary.totalExpenses - prevSummary.totalExpenses;
  const expenseDeltaPct =
    prevSummary.totalExpenses > 0
      ? Math.round((expenseDelta / prevSummary.totalExpenses) * 100)
      : 0;

  const aiSummaryText = `${user.fullName}'s ${selectedMonth} financial report reflects ${formatMoney(
    reportSummary.income
  )} in total income and ${formatMoney(
    reportSummary.totalExpenses
  )} in expenses (${expenseDeltaPct >= 0 ? `+${expenseDeltaPct}%` : `${expenseDeltaPct}%`} vs ${prevMonthKey}). Net surplus stands at ${formatMoney(
    reportSummary.availableBalance
  )} (${reportSummary.savingsRate}% savings rate), achieving ${Math.min(
    100,
    Math.round((savingsGoal.monthlyAllocated / Math.max(1, savingsGoal.monthlyTarget)) * 100)
  )}% of the monthly savings allocation target.`;

  return (
    <div className="space-y-6 print-area">
      {/* Header & Export Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
            Financial Intelligence Report
          </h2>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            Comprehensive monthly statement, category variance, and savings performance summary.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none focus:border-[#167D5A]"
          >
            {[...MONTHS_TIMELINE].reverse().map((m) => (
              <option key={m.key} value={m.key}>
                {m.label} 2026 ({m.key})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => exportTransactionsToCsv(monthTransactions, `finmind-report-${selectedMonth}.csv`)}
            className="h-9 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 hover:border-[#167D5A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#167D5A]" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-4 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download PDF
          </button>
        </div>
      </div>

      {/* Report KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <ReportCard
          title="Income Summary"
          value={formatMoney(reportSummary.income)}
          subtitle={`Previous month: ${formatMoney(prevSummary.income)}`}
        />
        <ReportCard
          title="Expense Summary"
          value={formatMoney(reportSummary.totalExpenses)}
          subtitle={`${expenseDeltaPct >= 0 ? '+' : ''}${expenseDeltaPct}% vs ${prevMonthKey}`}
        />
        <ReportCard
          title="Savings Performance"
          value={formatMoney(reportSummary.availableBalance)}
          subtitle={`${reportSummary.savingsRate}% net savings rate`}
          highlight
        />
        <ReportCard
          title="Goal Benchmark"
          value={formatMoney(savingsGoal.monthlyTarget)}
          subtitle={`${formatMoney(savingsGoal.monthlyAllocated)} allocated this month`}
        />
      </div>

      {/* AI Financial Summary */}
      <AIInsightCard
        title="AI Financial Summary"
        badge={`Report · ${selectedMonth}`}
        message={aiSummaryText}
      />

      {/* Month-to-Month Category Comparison Chart + Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5">
          <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white mb-1">
            Month-to-Month Comparison
          </h3>
          <p className="text-xs text-[#64748B] mb-4">
            {selectedMonth} vs {prevMonthKey} across spending categories
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryComparison} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={theme === 'dark' ? '#1E293B' : '#EEF2F0'}
                  vertical={false}
                />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatMoney(v, { compact: true })}
                />
                <Tooltip formatter={(v) => formatMoney(v)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="previous" name={prevMonthKey} fill="#94A3B8" radius={[6, 6, 0, 0]} maxBarSize={22} />
                <Bar dataKey="current" name={selectedMonth} fill="#167D5A" radius={[6, 6, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5EAE7] dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                Category-wise Analysis
              </h3>
              <p className="text-xs text-[#64748B]">Variance breakdown for {selectedMonth}</p>
            </div>
            <Printer className="w-4 h-4 text-[#64748B] no-print" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5EAE7] dark:border-slate-800 text-[11px] uppercase text-[#64748B]">
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Previous</th>
                  <th className="py-3 px-4 text-right">Selected</th>
                  <th className="py-3 px-4 text-right">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAE7]/70 dark:divide-slate-800">
                {categoryComparison.map((row) => (
                  <tr key={row.category}>
                    <td className="py-3 px-4 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: CATEGORY_COLORS[row.category] || '#64748B' }}
                        />
                        {row.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right text-[#64748B]">{formatMoney(row.previous)}</td>
                    <td className="py-3 px-4 text-right font-semibold">{formatMoney(row.current)}</td>
                    <td
                      className={`py-3 px-4 text-right font-semibold ${
                        row.diff > 0 ? 'text-amber-600' : 'text-[#167D5A]'
                      }`}
                    >
                      {row.diff > 0 ? '+' : ''}
                      {row.pct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
