import React from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Calendar, Info, PiggyBank, TrendingUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { USE_LIVE_BACKEND } from '../../services/apiClient';
import { CATEGORY_COLORS } from '../../utils/financialCalculations';
import ForecastChart from '../../components/forecast/ForecastChart';
import AIInsightCard from '../../components/common/AIInsightCard';

export default function ForecastPage() {
  const { forecastData, aiForecast, currentSummary, formatMoney } = useApp();

  const useLive = USE_LIVE_BACKEND && aiForecast;
  const hasLiveData = useLive ? aiForecast.has_data : true;

  const predictedNextMonth = useLive
    ? aiForecast.predicted_next_month_expenses || 0
    : forecastData.predictedNextMonth;
  const rangeLow = useLive ? aiForecast.prediction_range?.low || 0 : forecastData.rangeLow;
  const rangeHigh = useLive ? aiForecast.prediction_range?.high || 0 : forecastData.rangeHigh;
  const estimatedSavings = useLive
    ? aiForecast.estimated_next_month_savings || 0
    : forecastData.estimatedSavings;
  const avgIncome = useLive
    ? aiForecast.predicted_next_month_income || 0
    : forecastData.avgIncome;

  const chartSeries = useLive
    ? [
        ...(aiForecast.historical_series || []).map((pt) => ({
          month: pt.month,
          actual: pt.actual_expenses,
          forecast: null,
        })),
        ...(aiForecast.has_data
          ? [
              {
                month: `${aiForecast.forecast_month} (Est.)`,
                actual: null,
                forecast: predictedNextMonth,
                rangeLow,
                rangeHigh,
              },
            ]
          : []),
      ]
    : forecastData.chartSeries;

  const categoryRows = useLive
    ? (aiForecast.category_forecasts || []).map((r) => ({
        category: r.category,
        current: r.latest_actual,
        forecast: r.predicted,
        low: r.range_low,
        high: r.range_high,
        changePct: r.expected_shift_pct ?? 0,
      }))
    : forecastData.categoryForecasts;

  const topCat = categoryRows?.[0];
  const aiExplanation = useLive
    ? `${aiForecast.explanation} (${aiForecast.disclaimer})`
    : `Based on 6 months of historical spending (Jul–Dec 2026), our weighted trend model estimates January 2027 expenses at ${formatMoney(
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
          {useLive
            ? `Statistical Forecast (${aiForecast.data_sufficiency || 'baseline'} history) · Not Guaranteed`
            : 'Estimates & Prediction Ranges (±7%)'}
        </span>
      </div>

      {useLive && aiForecast.overrun_risk && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 p-4 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Potential Budget Overrun Projected</p>
            <p className="mt-0.5">
              Estimated next-month expenses ({formatMoney(predictedNextMonth)}) exceed your monthly budget (
              {formatMoney(aiForecast.monthly_budget)}) by ~{formatMoney(aiForecast.projected_overrun_amount)}.
            </p>
          </div>
        </div>
      )}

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
            {formatMoney(predictedNextMonth)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Prediction Range:{' '}
            <strong className="text-[#172B25] dark:text-slate-200">
              {formatMoney(rangeLow)} – {formatMoney(rangeHigh)}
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
            {formatMoney(estimatedSavings)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Based on avg income of {formatMoney(avgIncome)}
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
          <p className="text-xs text-[#64748B] mt-1">Verified ledger spend</p>
        </motion.div>
      </div>

      {/* Forecast Comparison Chart */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
        <div className="mb-4">
          <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
            Historical Spending vs Next-Month Forecast
          </h3>
          <p className="text-xs text-[#64748B]">
            Actual monthly totals compared against estimated next-month projection
          </p>
        </div>
        {hasLiveData && chartSeries.length > 0 ? (
          <ForecastChart chartSeries={chartSeries} />
        ) : (
          <p className="py-12 text-center text-xs text-[#64748B]">
            Log expense transactions to visualize historical trends alongside projected estimates.
          </p>
        )}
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
            Estimated next-month expenditure per category with uncertainty bands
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
              {categoryRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#64748B]">
                    No category expenditure history recorded yet.
                  </td>
                </tr>
              ) : (
                categoryRows.map((row) => {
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
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
