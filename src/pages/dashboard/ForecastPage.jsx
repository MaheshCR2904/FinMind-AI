import React from 'react';
import { motion } from 'framer-motion';
import { Info, PiggyBank, TrendingUp, Calendar } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CATEGORY_COLORS } from '../../utils/financialCalculations';
import ForecastChart from '../../components/forecast/ForecastChart';
import AIInsightCard from '../../components/common/AIInsightCard';

export default function ForecastPage() {
  const { forecastData, currentSummary, formatMoney } = useApp();

  const topCat = forecastData.categoryForecasts?.[0];
  const aiExplanation = `Based on 6 months of historical spending (Jul–Dec 2026), our weighted trend model estimates January 2027 expenses at ${formatMoney(
    forecastData.predictedNextMonth
  )} (prediction range: ${formatMoney(forecastData.rangeLow)} to ${formatMoney(
    forecastData.rangeHigh
  )}). ${
    topCat
      ? `${topCat.category} is projected as your largest category at ~${formatMoney(topCat.forecast)}.`
      : ''
  } Keeping variable spend near the lower bound yields an estimated ${formatMoney(
    forecastData.estimatedSavings
  )} in monthly savings.`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
            Expense Forecast
          </h2>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            Next-month spending predictions and confidence ranges derived from your historical ledger.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-medium">
          <Info className="w-3.5 h-3.5" />
          Estimates & Prediction Ranges (±7%)
        </span>
      </div>

      {/* Top Forecast KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0 }}
          whileHover={{ y: -2 }}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 transition-shadow hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Predicted Next-Month Expenses</span>
            <TrendingUp className="w-4 h-4 text-[#167D5A]" />
          </div>
          <p className="font-display font-bold text-2xl text-[#172B25] dark:text-white mt-2">
            {formatMoney(forecastData.predictedNextMonth)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Prediction Range:{' '}
            <strong className="text-[#172B25] dark:text-slate-200">
              {formatMoney(forecastData.rangeLow)} – {formatMoney(forecastData.rangeHigh)}
            </strong>
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.06 }}
          whileHover={{ y: -2 }}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 transition-shadow hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Estimated Next-Month Savings</span>
            <PiggyBank className="w-4 h-4 text-[#167D5A]" />
          </div>
          <p className="font-display font-bold text-2xl text-[#167D5A] dark:text-emerald-400 mt-2">
            {formatMoney(forecastData.estimatedSavings)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Based on avg income of {formatMoney(forecastData.avgIncome)}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.12 }}
          whileHover={{ y: -2 }}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 transition-shadow hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#64748B]">Current Month Actual</span>
            <Calendar className="w-4 h-4 text-[#64748B]" />
          </div>
          <p className="font-display font-bold text-2xl text-[#172B25] dark:text-white mt-2">
            {formatMoney(currentSummary.totalExpenses)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">December 2026 verified spend</p>
        </motion.div>
      </div>

      {/* Forecast Comparison Chart */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
        <div className="mb-4">
          <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
            Historical Spending vs Next-Month Forecast
          </h3>
          <p className="text-xs text-[#64748B]">
            Actual monthly totals (Jul–Dec) compared against projected January estimate
          </p>
        </div>
        <ForecastChart chartSeries={forecastData.chartSeries} />
      </div>

      {/* AI Explanation */}
      <AIInsightCard
        title="AI Forecast Explanation"
        badge="Estimated Projection"
        message={aiExplanation}
      />

      {/* Category-wise Forecast Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 overflow-hidden shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
        <div className="px-5 py-4 border-b border-[#E5EAE7] dark:border-slate-800">
          <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
            Category-wise Forecast & Ranges
          </h3>
          <p className="text-xs text-[#64748B]">
            Estimated January 2027 expenditure per category with ±10% sensitivity bands
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5EAE7] dark:border-slate-800 text-[11px] uppercase tracking-wider text-[#64748B]">
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Current Month</th>
                <th className="py-3 px-4 text-right">Predicted (Est.)</th>
                <th className="py-3 px-4 text-right">Prediction Range</th>
                <th className="py-3 px-4 text-right">Expected Shift</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAE7]/70 dark:divide-slate-800">
              {forecastData.categoryForecasts.map((row) => {
                const color = CATEGORY_COLORS[row.category] || '#64748B';
                return (
                  <tr key={row.category} className="hover:bg-[#F7F9FC]/70 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-4 font-semibold text-[#172B25] dark:text-slate-100">
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                        {row.category}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">{formatMoney(row.current)}</td>
                    <td className="py-3.5 px-4 text-right font-bold text-[#167D5A]">
                      {formatMoney(row.forecast)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-[#64748B]">
                      {formatMoney(row.low)} – {formatMoney(row.high)}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-semibold ${
                        row.changePct > 0 ? 'text-amber-600' : 'text-[#167D5A]'
                      }`}
                    >
                      {row.changePct > 0 ? `+${row.changePct}%` : `${row.changePct}%`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
