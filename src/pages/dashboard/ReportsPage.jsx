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
import { Download, FileSpreadsheet, FileText, Printer, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MONTHS_TIMELINE } from '../../data/mockData';
import { analyticsService } from '../../services/analyticsService';
import { USE_LIVE_BACKEND } from '../../services/apiClient';
import { calculateMonthlySummary, CATEGORY_COLORS } from '../../utils/financialCalculations';
import { exportTransactionsToCsv } from '../../utils/formatters';
import ReportCard from '../../components/reports/ReportCard';
import AIInsightCard from '../../components/common/AIInsightCard';

const REPORT_QUESTIONS = [
  'Explain my monthly financial performance.',
  'Why did my expenses increase?',
  'Which category needs attention?',
  'How can I improve my savings rate?',
];

export default function ReportsPage() {
  const { transactions, savingsGoal, formatMoney, user, theme } = useApp();
  const [selectedMonth, setSelectedMonth] = useState('2026-12');
  const [reportType, setReportType] = useState('monthly');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const [savedReports, setSavedReports] = useState([]);
  const [activeReport, setActiveReport] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [aiQuestion, setAiQuestion] = useState('Summarize my financial report.');
  const [aiAnswer, setAiAnswer] = useState(null);
  const [explaining, setExplaining] = useState(false);

  useEffect(() => {
    if (!USE_LIVE_BACKEND) return;
    analyticsService
      .fetchReports()
      .then((list) => {
        setSavedReports(list);
        if (list.length > 0) setActiveReport(list[0]);
      })
      .catch(() => {});
  }, []);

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

  const handleGenerateReport = async () => {
    if (!USE_LIVE_BACKEND) return;
    setErrorMsg('');
    if (reportType === 'custom' && (!customStart || !customEnd)) {
      setErrorMsg('Please select both start and end dates for a custom report.');
      return;
    }
    try {
      setGenerating(true);
      const payload =
        reportType === 'custom'
          ? { report_type: 'custom', start_date: customStart, end_date: customEnd }
          : { report_type: reportType, month: selectedMonth };
      const generated = await analyticsService.generateReport(payload);
      if (generated) {
        setActiveReport(generated);
        setSavedReports((prev) => [generated, ...prev]);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not generate financial report.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async (fmt) => {
    if (!USE_LIVE_BACKEND) {
      if (fmt === 'csv') {
        exportTransactionsToCsv(monthTransactions, `finmind-report-${selectedMonth}.csv`);
      } else {
        window.print();
      }
      return;
    }

    setErrorMsg('');
    try {
      setDownloading(true);
      let target = activeReport;
      if (!target) {
        target = await analyticsService.generateReport({
          report_type: reportType === 'custom' ? 'monthly' : reportType,
          month: selectedMonth,
        });
        if (target) {
          setActiveReport(target);
          setSavedReports((prev) => [target, ...prev]);
        }
      }
      if (target?.id) {
        await analyticsService.downloadReport(
          target.id,
          fmt,
          `finmind-${target.report_type}-${target.start_date}-to-${target.end_date}`
        );
      }
    } catch (err) {
      setErrorMsg(err.message || `Could not download ${fmt.toUpperCase()} report.`);
    } finally {
      setDownloading(false);
    }
  };

  const handleAskReportAI = async (questionOverride) => {
    const q = (questionOverride ?? aiQuestion).trim();
    if (!q || !USE_LIVE_BACKEND) return;
    setExplaining(true);
    setErrorMsg('');
    try {
      const payload = activeReport?.id ? { question: q, report_id: activeReport.id } : { question: q };
      const res = await analyticsService.explainReport(payload);
      setAiAnswer(res);
    } catch (err) {
      setErrorMsg(err.message || 'Could not generate AI report explanation.');
    } finally {
      setExplaining(false);
    }
  };

  const displaySummary = activeReport
    ? {
        income: activeReport.summary.total_income,
        expenses: activeReport.summary.total_expenses,
        net: activeReport.summary.net_savings,
        rate: activeReport.summary.savings_rate_pct,
        goalPct: activeReport.summary.savings_goal_completion_pct,
      }
    : {
        income: reportSummary.income,
        expenses: reportSummary.totalExpenses,
        net: reportSummary.availableBalance,
        rate: reportSummary.savingsRate,
        goalPct: Math.min(100, Math.round((savingsGoal.monthlyAllocated / Math.max(1, savingsGoal.monthlyTarget)) * 100)),
      };

  const aiSummaryText = activeReport
    ? `${activeReport.period_label}: ${activeReport.observations?.join(' ') || ''}`
    : `${user.fullName}'s ${selectedMonth} financial report reflects ${formatMoney(
        reportSummary.income
      )} in total income and ${formatMoney(
        reportSummary.totalExpenses
      )} in expenses (${expenseDeltaPct >= 0 ? `+${expenseDeltaPct}%` : `${expenseDeltaPct}%`} vs ${prevMonthKey}). Net surplus stands at ${formatMoney(
        reportSummary.availableBalance
      )} (${reportSummary.savingsRate}% savings rate), achieving ${displaySummary.goalPct}% of the monthly savings allocation target.`;

  return (
    <div className="space-y-6 print-area">
      {/* Header & Export Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
            Financial Intelligence Report
          </h2>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            Generate weekly, monthly, quarterly, yearly, or custom statements with PDF/CSV exports and AI explanations.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            aria-label="Report type"
            className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold focus:outline-none focus:border-[#167D5A]"
          >
            <option value="weekly">Weekly Report</option>
            <option value="monthly">Monthly Report</option>
            <option value="quarterly">Quarterly Report</option>
            <option value="yearly">Yearly Report</option>
            <option value="custom">Custom Range</option>
          </select>

          {reportType === 'custom' ? (
            <>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </>
          ) : (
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
          )}

          {USE_LIVE_BACKEND && (
            <button
              type="button"
              onClick={handleGenerateReport}
              disabled={generating}
              className="h-9 px-3.5 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <FileText className="w-3.5 h-3.5" />
              {generating ? 'Generating...' : 'Generate Report'}
            </button>
          )}

          <button
            type="button"
            onClick={() => handleDownload('csv')}
            disabled={downloading}
            className="h-9 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 hover:border-[#167D5A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#167D5A]" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => handleDownload('pdf')}
            disabled={downloading}
            className="h-9 px-4 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download PDF
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Report KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <ReportCard
          title="Income Summary"
          value={formatMoney(displaySummary.income)}
          subtitle={activeReport ? activeReport.period_label : `Previous month: ${formatMoney(prevSummary.income)}`}
        />
        <ReportCard
          title="Expense Summary"
          value={formatMoney(displaySummary.expenses)}
          subtitle={activeReport ? `${activeReport.transactions_count} transactions` : `${expenseDeltaPct >= 0 ? '+' : ''}${expenseDeltaPct}% vs ${prevMonthKey}`}
        />
        <ReportCard
          title="Savings Performance"
          value={formatMoney(displaySummary.net)}
          subtitle={`${displaySummary.rate}% net savings rate`}
          highlight
        />
        <ReportCard
          title="Goal Completion"
          value={`${displaySummary.goalPct}%`}
          subtitle={activeReport?.summary?.budget_utilization_pct !== null && activeReport?.summary?.budget_utilization_pct !== undefined ? `Budget used: ${activeReport.summary.budget_utilization_pct}%` : `Target: ${formatMoney(savingsGoal.monthlyTarget)}`}
        />
      </div>

      {/* AI Financial Summary */}
      <AIInsightCard
        title="AI Financial Summary"
        badge={activeReport ? activeReport.period_label : `Report · ${selectedMonth}`}
        message={aiSummaryText}
      />

      {/* AI Report Explanations (Module 6) */}
      {USE_LIVE_BACKEND && (
        <div className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#167D5A]" />
            <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
              Ask AI About This Report
            </h3>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {REPORT_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  setAiQuestion(q);
                  handleAskReportAI(q);
                }}
                className="px-3 py-1 rounded-full text-xs border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 hover:border-[#167D5A] text-[#172B25] dark:text-slate-200 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAskReportAI();
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              placeholder="Ask why expenses changed or how to improve savings..."
              className="flex-1 h-10 px-3.5 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs focus:outline-none focus:border-[#167D5A]"
            />
            <button
              type="submit"
              disabled={explaining}
              className="h-10 px-4 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {explaining ? 'Explaining...' : 'Explain Report'}
            </button>
          </form>

          {aiAnswer && (
            <div className="rounded-xl bg-[#F7F9FC] dark:bg-slate-800/50 border border-[#E5EAE7] dark:border-slate-800 p-4 space-y-3 text-xs">
              <p className="text-sm text-[#172B25] dark:text-slate-100 leading-relaxed">
                {aiAnswer.explanation}
              </p>
              {aiAnswer.actual_facts?.length > 0 && (
                <div>
                  <p className="font-semibold text-[#64748B] uppercase text-[10px]">Verified Facts</p>
                  <ul className="mt-1 space-y-1 text-[#172B25] dark:text-slate-200">
                    {aiAnswer.actual_facts.map((f, i) => (
                      <li key={i}>• {f}</li>
                    ))}
                  </ul>
                </div>
              )}
              {aiAnswer.recommendations?.length > 0 && (
                <div>
                  <p className="font-semibold text-[#167D5A] uppercase text-[10px]">Advisory Recommendations</p>
                  <ul className="mt-1 space-y-1 text-[#172B25] dark:text-slate-200">
                    {aiAnswer.recommendations.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Saved Reports Selector (Live Mode) */}
      {USE_LIVE_BACKEND && savedReports.length > 0 && (
        <div className="no-print rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#64748B] mr-1">Generated History:</span>
          {savedReports.slice(0, 6).map((rep) => (
            <button
              key={rep.id}
              type="button"
              onClick={() => setActiveReport(rep)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                activeReport?.id === rep.id
                  ? 'bg-[#E4F4EB] border-[#167D5A] text-[#167D5A]'
                  : 'border-[#E5EAE7] dark:border-slate-700 text-[#64748B]'
              }`}
            >
              {rep.period_label}
            </button>
          ))}
        </div>
      )}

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
              <p className="text-xs text-[#64748B]">
                {activeReport ? `Breakdown for ${activeReport.period_label}` : `Variance breakdown for ${selectedMonth}`}
              </p>
            </div>
            <Printer className="w-4 h-4 text-[#64748B] no-print" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5EAE7] dark:border-slate-800 text-[11px] uppercase text-[#64748B]">
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">{activeReport ? 'Share' : 'Previous'}</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">{activeReport ? 'Count' : 'Variance'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAE7]/70 dark:divide-slate-800">
                {activeReport ? (
                  (activeReport.category_breakdown || []).map((row) => (
                    <tr key={row.category}>
                      <td className="py-3 px-4 font-semibold">{row.category}</td>
                      <td className="py-3 px-4 text-right text-[#64748B]">{row.share_pct}%</td>
                      <td className="py-3 px-4 text-right font-semibold">{formatMoney(row.actual)}</td>
                      <td className="py-3 px-4 text-right text-[#64748B]">{row.count}</td>
                    </tr>
                  ))
                ) : (
                  categoryComparison.map((row) => (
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
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
