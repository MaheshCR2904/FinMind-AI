import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGSAP } from '@gsap/react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  FlaskConical,
  MessageSquareText,
  Plus,
  Target,
  Upload,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getGreetingByHour, formatShortDate } from '../../utils/formatters';
import {
  attachInteractiveHover,
  createSafeSplitHeading,
  gsap,
  prefersReducedMotion,
  registerGsapPlugins,
} from '../../utils/gsapAnimations';
import FinancialSummaryCard from '../../components/dashboard/FinancialSummaryCard';
import FinancialHealthCard from '../../components/dashboard/FinancialHealthCard';
import IncomeExpenseChart from '../../components/dashboard/IncomeExpenseChart';
import SpendingChart from '../../components/dashboard/SpendingChart';
import SavingsProgressCard from '../../components/dashboard/SavingsProgressCard';
import AIInsightCard from '../../components/common/AIInsightCard';
import TransactionTable from '../../components/transactions/TransactionTable';
import TransactionModal from '../../components/transactions/TransactionModal';
import LoadingSkeleton from '../../components/common/LoadingSkeleton';
import { USE_LIVE_BACKEND } from '../../services/apiClient';

registerGsapPlugins();

export default function DashboardPage() {
  const {
    user,
    currentSummary,
    overallTotals,
    financialProfile,
    savingsGoal,
    savingsGoalsList,
    savingsGoalsSummary,
    transactions,
    loadingTransactions,
    upcomingPayments,
    shoppingDeltaPct,
    addTransaction,
    formatMoney,
    setAssistantDrawerOpen,
    aiInsights,
    aiExecutiveSummary,
    aiHealth,
    loadingAi,
    refreshAiIntelligence,
  } = useApp();

  const hasGoals = savingsGoalsList && savingsGoalsList.length > 0;
  const activeGoalTarget = hasGoals ? savingsGoalsSummary.total_target || 0 : savingsGoal.monthlyTarget;
  const activeGoalSaved = hasGoals ? savingsGoalsSummary.total_saved || 0 : savingsGoal.monthlyAllocated;
  const remainingBudget =
    financialProfile?.monthly_budget > 0
      ? financialProfile.monthly_budget - currentSummary.totalExpenses
      : null;

  const navigate = useNavigate();
  const [chartTab, setChartTab] = useState('bar');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState('expense');
  const pageRef = useRef(null);
  const greetingHeadingRef = useRef(null);

  useGSAP(
    () => {
      const root = pageRef.current;
      if (!root) return;

      const cleanupHover = attachInteractiveHover(root.querySelectorAll('.gsap-action-btn'), {
        scale: 1.03,
        y: -2,
        duration: 0.22,
      });

      if (prefersReducedMotion()) {
        return () => cleanupHover();
      }

      const split = createSafeSplitHeading(greetingHeadingRef.current);
      const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });

      if (split?.chars?.length) {
        tl.from(split.chars, {
          yPercent: 105,
          opacity: 0,
          duration: 0.7,
          stagger: 0.015,
          ease: 'expo.out',
        });
      }

      tl.from(
        '.gsap-action-btn',
        {
          y: 12,
          opacity: 0,
          duration: 0.5,
          stagger: 0.06,
          ease: 'power3.out',
        },
        '-=0.45'
      );

      gsap.from('.gsap-dash-panel', {
        y: 22,
        opacity: 0,
        duration: 0.65,
        stagger: 0.1,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.gsap-dash-panel',
          start: 'top 90%',
          once: true,
        },
      });

      return () => {
        cleanupHover();
        split?.revert();
      };
    },
    { scope: pageRef }
  );

  const greeting = getGreetingByHour();
  const recentTransactions = transactions.slice(0, 5);

  const openQuickModal = (type) => {
    setModalType(type);
    setModalOpen(true);
  };

  const insightText =
    currentSummary.income === 0 && currentSummary.totalExpenses === 0
      ? 'Welcome! Add your first income or expense transaction, or upload a CSV/PDF bank statement to generate personalized AI financial insights.'
      : shoppingDeltaPct > 0
      ? `Your shopping expenses increased by ${shoppingDeltaPct}% compared with last month. Reducing unnecessary purchases could help you reach your ${formatMoney(
          savingsGoal.monthlyTarget
        )} savings goal sooner.`
      : `Your spending is well balanced this month. Redirecting ${formatMoney(
          Math.max(0, currentSummary.availableBalance - savingsGoal.monthlyAllocated)
        )} of unallocated cash can accelerate your reserve goal.`;

  return (
    <div ref={pageRef} className="space-y-6">
      {/* Greeting Header & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2
            ref={greetingHeadingRef}
            className="font-display font-bold text-2xl sm:text-[26px] text-[#172B25] dark:text-white tracking-tight"
          >
            {greeting}, {user.name}!
          </h2>
          <p className="text-sm text-[#64748B] dark:text-slate-400 mt-0.5">
            Here&apos;s your financial overview for December 2026.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openQuickModal('expense')}
            className="gsap-action-btn px-3.5 py-2 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Expense
          </button>
          <button
            type="button"
            onClick={() => openQuickModal('income')}
            className="gsap-action-btn px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 hover:border-[#167D5A] text-[#172B25] dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowDownLeft className="w-3.5 h-3.5 text-[#167D5A]" />
            Add Income
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard/simulator')}
            className="gsap-action-btn px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 hover:border-[#167D5A] text-[#172B25] dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FlaskConical className="w-3.5 h-3.5 text-[#167D5A]" />
            What-If
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard/documents')}
            className="gsap-action-btn px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 hover:border-[#167D5A] text-[#172B25] dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#64748B]" />
            Upload Statement
          </button>
        </div>
      </div>

      {/* 4 Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <FinancialSummaryCard
          title="Monthly Income"
          value={formatMoney(currentSummary.income)}
          trendLabel={
            financialProfile?.monthly_income > 0
              ? `Profile: ${formatMoney(financialProfile.monthly_income)}`
              : 'Verified payroll'
          }
          trendDirection="up"
          subtitle="December 2026"
          icon={ArrowDownLeft}
          accentColor="emerald"
          delay={0}
        />
        <FinancialSummaryCard
          title="Total Expenses"
          value={formatMoney(currentSummary.totalExpenses)}
          trendLabel={`${
            currentSummary.income > 0
              ? Math.round((currentSummary.totalExpenses / currentSummary.income) * 100)
              : 0
          }% of income`}
          trendDirection="neutral"
          subtitle={
            remainingBudget !== null
              ? `Remaining budget: ${formatMoney(remainingBudget)}`
              : `${Object.values(currentSummary.categoryTotals || {}).filter((v) => v > 0).length} active categories`
          }
          icon={ArrowUpRight}
          accentColor="slate"
          delay={0.05}
        />
        <FinancialSummaryCard
          title="Available Balance"
          value={formatMoney(currentSummary.availableBalance)}
          trendLabel={`${currentSummary.savingsRate}% surplus`}
          trendDirection={currentSummary.availableBalance >= 0 ? 'up' : 'down'}
          subtitle={
            overallTotals.availableBalance !== currentSummary.availableBalance
              ? `All-time net: ${formatMoney(overallTotals.availableBalance)}`
              : 'After monthly expenses'
          }
          icon={Wallet}
          accentColor="sky"
          delay={0.1}
        />
        <FinancialSummaryCard
          title="Savings Goal"
          value={formatMoney(activeGoalTarget)}
          trendLabel={`${formatMoney(activeGoalSaved)} saved`}
          trendDirection="up"
          subtitle={`${
            activeGoalTarget > 0
              ? Math.min(100, Math.round((activeGoalSaved / activeGoalTarget) * 100))
              : 0
          }% achieved`}
          icon={Target}
          accentColor="emerald"
          delay={0.15}
        />
      </div>

      {/* AI Insight Card */}
      <AIInsightCard
        title={aiInsights?.[0]?.title || 'AI Financial Insight'}
        badge={USE_LIVE_BACKEND ? 'Live AI Analysis' : 'AI-Generated Insight'}
        message={
          USE_LIVE_BACKEND
            ? aiExecutiveSummary || aiInsights?.[0]?.description || insightText
            : insightText
        }
        actionLabel="Ask FinMind AI how to optimize this"
        onAction={() => setAssistantDrawerOpen(true)}
      />

      {USE_LIVE_BACKEND && aiInsights?.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {aiInsights.slice(0, 3).map((ins) => (
            <div
              key={ins.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#172B25] dark:text-slate-100">
                  {ins.title}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                    ins.severity === 'high'
                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      : ins.severity === 'medium'
                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-[#E4F4EB] text-[#167D5A] dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
                >
                  {ins.severity}
                </span>
              </div>
              <p className="text-xs text-[#64748B] dark:text-slate-400">{ins.description}</p>
              {ins.recommendation && (
                <p className="text-[11px] font-medium text-[#167D5A] dark:text-emerald-400">
                  Tip: {ins.recommendation}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {USE_LIVE_BACKEND && (
        <FinancialHealthCard
          health={aiHealth}
          loading={loadingAi}
          onRefresh={() => refreshAiIntelligence({ analyze: true })}
        />
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="gsap-dash-panel lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-slate-100">
                {chartTab === 'bar' ? 'Income vs Expenses' : 'Monthly Spending & Surplus Trend'}
              </h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                6-month verified cash-flow history (Jul – Dec 2026)
              </p>
            </div>
            <div className="inline-flex p-1 rounded-xl bg-[#F7F9FC] dark:bg-slate-800 border border-[#E5EAE7] dark:border-slate-700">
              <button
                type="button"
                onClick={() => setChartTab('bar')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  chartTab === 'bar'
                    ? 'bg-white dark:bg-slate-900 text-[#167D5A] shadow-xs'
                    : 'text-[#64748B]'
                }`}
              >
                Income vs Expenses
              </button>
              <button
                type="button"
                onClick={() => setChartTab('area')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  chartTab === 'area'
                    ? 'bg-white dark:bg-slate-900 text-[#167D5A] shadow-xs'
                    : 'text-[#64748B]'
                }`}
              >
                Spending Trends
              </button>
            </div>
          </div>

          <IncomeExpenseChart mode={chartTab} />
        </div>

        <div className="gsap-dash-panel lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
          <div className="mb-4">
            <h3 className="font-display font-bold text-base text-[#172B25] dark:text-slate-100">
              Category-wise Expenditure
            </h3>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              December breakdown totaling {formatMoney(currentSummary.totalExpenses)}
            </p>
          </div>
          <SpendingChart categoryTotals={currentSummary.categoryTotals} />
        </div>
      </div>

      {/* Bottom Grid: Recent Transactions + Savings Progress + Upcoming Payments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Recent Transactions */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 shadow-[0_2px_12px_rgba(23,43,37,0.03)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5EAE7] dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-slate-100">
                Recent Transactions
              </h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Latest verified ledger activity
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/dashboard/transactions')}
              className="text-xs font-semibold text-[#167D5A] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>

          {loadingTransactions ? (
            <div className="p-5">
              <LoadingSkeleton rows={4} />
            </div>
          ) : (
            <TransactionTable transactions={recentTransactions} compact />
          )}
        </div>

        {/* Right Stack: Savings Progress + Upcoming Payments + Quick Actions */}
        <div className="lg:col-span-5 space-y-5">
          <SavingsProgressCard onAdjust={() => navigate('/dashboard/budget')} />

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#167D5A]" />
                <h3 className="font-display font-bold text-sm text-[#172B25] dark:text-slate-100">
                  Upcoming Payments
                </h3>
              </div>
              <span className="text-[11px] font-medium text-[#64748B]">Next 30 days</span>
            </div>

            <div className="space-y-2.5">
              {upcomingPayments.map((pay) => (
                <div
                  key={pay.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F7F9FC] dark:bg-slate-800/50 border border-[#E5EAE7]/70 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#172B25] dark:text-slate-100 truncate">
                      {pay.title}
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Due {formatShortDate(pay.dueDate)} ·{' '}
                      <span className={pay.autopay ? 'text-[#167D5A] font-medium' : ''}>
                        {pay.autopay ? 'AutoPay' : 'Manual'}
                      </span>
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#172B25] dark:text-slate-100 shrink-0">
                    {formatMoney(pay.amount)}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => navigate('/dashboard/assistant')}
              className="mt-4 w-full py-2.5 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 hover:bg-[#d5eee0] text-[#167D5A] dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              Open Full AI Financial Assistant
            </button>
          </div>
        </div>
      </div>

      <TransactionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        defaultType={modalType}
        onSubmit={addTransaction}
      />
    </div>
  );
}
