import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Check, RefreshCw, Sparkles, Sliders } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { aiService } from '../../services/aiService';
import { USE_LIVE_BACKEND } from '../../services/apiClient';
import { CATEGORY_COLORS, generateDeterministicBudget } from '../../utils/financialCalculations';
import AIInsightCard from '../../components/common/AIInsightCard';

const PRIORITY_OPTIONS = [
  'Upskilling & Education',
  'Nutrition & Dining',
  'Debt / Minimal Shopping',
  'Commute & Travel',
  'Health & Wellness',
];

export default function BudgetStudioPage() {
  const { currentSummary, financialProfile, savingsGoal, updateSavingsGoal, formatMoney, theme } = useApp();

  const initialIncome = financialProfile?.monthly_income || currentSummary.income || 30000;
  const [inputs, setInputs] = useState({
    monthlyIncome: initialIncome,
    fixedExpenses: (currentSummary.categoryTotals?.Rent || 4000) + (currentSummary.categoryTotals?.Bills || 0),
    variableExpenses: 14000,
    savingsGoal: savingsGoal.monthlyTarget || 8000,
    priorities: ['Upskilling & Education', 'Debt / Minimal Shopping'],
  });

  const [proposal, setProposal] = useState(() =>
    generateDeterministicBudget({
      monthlyIncome: initialIncome,
      fixedExpenses: (currentSummary.categoryTotals?.Rent || 4000) + (currentSummary.categoryTotals?.Bills || 0),
      variableExpenses: 14000,
      savingsGoal: savingsGoal.monthlyTarget || 8000,
      priorities: ['Upskilling & Education', 'Debt / Minimal Shopping'],
      actualCategoryTotals: currentSummary.categoryTotals,
    })
  );

  const [generatedNotice, setGeneratedNotice] = useState(false);
  const [aiPlanMeta, setAiPlanMeta] = useState(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [planError, setPlanError] = useState('');

  const togglePriority = (p) => {
    setInputs((prev) => ({
      ...prev,
      priorities: prev.priorities.includes(p)
        ? prev.priorities.filter((x) => x !== p)
        : [...prev.priorities, p],
    }));
  };

  const handleGenerate = async (e) => {
    e?.preventDefault?.();
    setPlanError('');
    if (USE_LIVE_BACKEND) {
      try {
        setLoadingPlan(true);
        const plan = await aiService.recommendBudget({
          monthly_income: Number(inputs.monthlyIncome) || 0,
          savings_target: Number(inputs.savingsGoal) || 0,
          priorities: inputs.priorities,
        });
        if (plan) {
          const allocations = (plan.category_limits || []).map((row) => ({
            category: row.category,
            type: row.group || 'Wants',
            recommended: row.recommended,
            actual: row.actual,
          }));
          const savingsTarget = plan.recommended_allocation?.savings ?? Number(inputs.savingsGoal || 0);
          const totalAllocatedExpenses = allocations.reduce((s, a) => s + a.recommended, 0);
          const unallocatedBuffer = (plan.monthly_income || inputs.monthlyIncome) - totalAllocatedExpenses - savingsTarget;
          setProposal({
            allocations,
            savingsTarget,
            totalAllocatedExpenses,
            unallocatedBuffer,
            isFeasible: totalAllocatedExpenses + savingsTarget <= (plan.monthly_income || inputs.monthlyIncome),
          });
          setAiPlanMeta(plan);
          setGeneratedNotice(true);
          setTimeout(() => setGeneratedNotice(false), 2600);
          return;
        }
      } catch (err) {
        setPlanError(err.message || 'Could not fetch AI budget recommendation.');
      } finally {
        setLoadingPlan(false);
      }
    }

    const next = generateDeterministicBudget({
      ...inputs,
      actualCategoryTotals: currentSummary.categoryTotals,
    });
    setProposal(next);
    setGeneratedNotice(true);
    setTimeout(() => setGeneratedNotice(false), 2600);
  };

  const handleAdjustAllocation = (category, newVal) => {
    const numeric = Math.max(0, Number(newVal) || 0);
    setProposal((prev) => {
      const allocations = prev.allocations.map((a) =>
        a.category === category ? { ...a, recommended: numeric } : a
      );
      const totalAllocatedExpenses = allocations.reduce((s, a) => s + a.recommended, 0);
      const unallocatedBuffer = inputs.monthlyIncome - totalAllocatedExpenses - prev.savingsTarget;
      return {
        ...prev,
        allocations,
        totalAllocatedExpenses,
        unallocatedBuffer,
        isFeasible: totalAllocatedExpenses + prev.savingsTarget <= inputs.monthlyIncome,
      };
    });
  };

  const applySavingsGoal = () => {
    updateSavingsGoal({
      ...savingsGoal,
      monthlyTarget: Number(inputs.savingsGoal) || 8000,
    });
    setGeneratedNotice(true);
    setTimeout(() => setGeneratedNotice(false), 2400);
  };

  const chartData = useMemo(
    () =>
      proposal.allocations.map((a) => ({
        category: a.category,
        Recommended: a.recommended,
        Actual: a.actual,
      })),
    [proposal.allocations]
  );

  const aiRecommendationText = useMemo(() => {
    const overBudget = proposal.allocations.filter((a) => a.actual > a.recommended);
    if (overBudget.length > 0) {
      const names = overBudget.map((o) => `${o.category} (${formatMoney(o.actual)} vs ${formatMoney(o.recommended)})`).join(', ');
      return `Your editable budget allocates ${formatMoney(proposal.totalAllocatedExpenses)} across expenses and reserves ${formatMoney(proposal.savingsTarget)} for savings. Watchlist: actual spending exceeds your proposed cap in ${names}. Adjusting Shopping or Entertainment by ₹1,000 restores full balance.`;
    }
    return `Your budget proposal leaves ${formatMoney(proposal.unallocatedBuffer)} as a flexible monthly buffer while meeting your ${formatMoney(proposal.savingsTarget)} savings goal. All categories are currently within recommended thresholds.`;
  }, [proposal, formatMoney]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
            AI Budget Studio
          </h2>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            Generate an editable AI budget proposal and compare recommended caps against actual spend.
          </p>
        </div>

        {generatedNotice && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E4F4EB] text-[#167D5A] text-xs font-semibold">
            <Check className="w-3.5 h-3.5" />
            Budget proposal updated
          </span>
        )}
      </div>

      {/* Input Studio + Monthly Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-4 shadow-[0_2px_12px_rgba(23,43,37,0.03)]"
        >
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#167D5A]" />
            <h3 className="font-display font-bold text-base text-[#172B25] dark:text-slate-100">
              Financial Inputs & Priorities
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Monthly Income (₹)
              </label>
              <input
                type="number"
                min="1000"
                value={inputs.monthlyIncome}
                onChange={(e) => setInputs((p) => ({ ...p, monthlyIncome: Number(e.target.value) }))}
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm font-semibold focus:outline-none focus:border-[#167D5A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Savings Goal (₹)
              </label>
              <input
                type="number"
                min="0"
                value={inputs.savingsGoal}
                onChange={(e) => setInputs((p) => ({ ...p, savingsGoal: Number(e.target.value) }))}
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm font-semibold focus:outline-none focus:border-[#167D5A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Fixed Expenses (Rent & Bills)
              </label>
              <input
                type="number"
                min="0"
                value={inputs.fixedExpenses}
                onChange={(e) => setInputs((p) => ({ ...p, fixedExpenses: Number(e.target.value) }))}
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm font-semibold focus:outline-none focus:border-[#167D5A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Expected Variable Spend
              </label>
              <input
                type="number"
                min="0"
                value={inputs.variableExpenses}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, variableExpenses: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm font-semibold focus:outline-none focus:border-[#167D5A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-2">
              Financial Priorities
            </label>
            <div className="flex flex-wrap gap-2">
              {PRIORITY_OPTIONS.map((p) => {
                const active = inputs.priorities.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePriority(p)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E4F4EB] dark:bg-emerald-950/60 border-[#167D5A] text-[#167D5A] dark:text-emerald-300'
                        : 'bg-[#F7F9FC] dark:bg-slate-800 border-[#E5EAE7] dark:border-slate-700 text-[#64748B]'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={loadingPlan}
            className="w-full py-2.5 rounded-xl bg-[#167D5A] hover:bg-[#126649] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {loadingPlan ? 'Analyzing Spending...' : 'Generate My AI Budget'}
          </button>
        </form>

        {/* Budget vs Actual Chart + Summary */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display font-bold text-base text-[#172B25] dark:text-slate-100">
                  Recommended Budget vs Actual Spending
                </h3>
                <p className="text-xs text-[#64748B]">
                  Adjust any category below to fine-tune your editable proposal
                </p>
              </div>
              <button
                type="button"
                onClick={applySavingsGoal}
                className="px-3 py-1.5 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300 text-xs font-semibold hover:bg-[#d5eee0] transition-colors cursor-pointer"
              >
                Sync Savings Goal to Dashboard
              </button>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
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
                  <Tooltip formatter={(val) => formatMoney(val)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Recommended" fill="#167D5A" radius={[6, 6, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="Actual" fill="#F59E0B" radius={[6, 6, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Summary Strip */}
            <div className="mt-4 pt-4 border-t border-[#E5EAE7] dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <p className="text-[#64748B]">Proposed Expenses</p>
                <p className="font-bold text-sm text-[#172B25] dark:text-white">
                  {formatMoney(proposal.totalAllocatedExpenses)}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Savings Target</p>
                <p className="font-bold text-sm text-[#167D5A]">{formatMoney(proposal.savingsTarget)}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Unallocated Buffer</p>
                <p
                  className={`font-bold text-sm ${
                    proposal.unallocatedBuffer >= 0 ? 'text-[#172B25] dark:text-white' : 'text-rose-600'
                  }`}
                >
                  {formatMoney(proposal.unallocatedBuffer)}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Plan Status</p>
                <p
                  className={`font-bold text-sm ${
                    proposal.isFeasible ? 'text-[#167D5A]' : 'text-rose-600'
                  }`}
                >
                  {proposal.isFeasible ? 'Balanced' : 'Over Income'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* AI Recommendation Card */}
      {planError && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {planError}
        </div>
      )}
      <AIInsightCard
        title="AI Budget Recommendations"
        badge={aiPlanMeta ? `Adaptive Split · ${aiPlanMeta.ai_source === 'llm' ? 'Live AI' : 'Data-Driven'}` : 'Editable AI Proposal'}
        message={
          aiPlanMeta
            ? `${aiPlanMeta.explanation}${
                aiPlanMeta.recommendations?.length
                  ? ` Key actions: ${aiPlanMeta.recommendations.join(' · ')}`
                  : ''
              }`
            : aiRecommendationText
        }
      />

      {aiPlanMeta?.recommended_allocation && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4">
            <p className="text-xs text-[#64748B]">Needs Allocation ({aiPlanMeta.recommended_allocation.needs_pct ?? 0}%)</p>
            <p className="font-display font-bold text-lg text-[#172B25] dark:text-white mt-0.5">
              {formatMoney(aiPlanMeta.recommended_allocation.needs)}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4">
            <p className="text-xs text-[#64748B]">Wants Allocation ({aiPlanMeta.recommended_allocation.wants_pct ?? 0}%)</p>
            <p className="font-display font-bold text-lg text-amber-600 mt-0.5">
              {formatMoney(aiPlanMeta.recommended_allocation.wants)}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4">
            <p className="text-xs text-[#64748B]">Target Savings ({aiPlanMeta.recommended_allocation.savings_pct ?? 0}%)</p>
            <p className="font-display font-bold text-lg text-[#167D5A] mt-0.5">
              {formatMoney(aiPlanMeta.recommended_allocation.savings)}
            </p>
          </div>
        </div>
      )}

      {/* Editable Category Allocation Cards */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display font-bold text-base text-[#172B25] dark:text-slate-100">
            Editable Category Allocations
          </h3>
          <button
            type="button"
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#167D5A] hover:underline cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reset to AI Proposal
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {proposal.allocations.map((item, idx) => {
            const pctUsed =
              item.recommended > 0 ? Math.min(140, Math.round((item.actual / item.recommended) * 100)) : 0;
            const over = item.actual > item.recommended;
            const color = CATEGORY_COLORS[item.category] || '#167D5A';

            return (
              <motion.div
                key={item.category}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.04 }}
                whileHover={{ y: -2 }}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 space-y-3 hover:shadow-md transition-shadow"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                    <span className="font-semibold text-sm text-[#172B25] dark:text-white">
                      {item.category}
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-[#F7F9FC] dark:bg-slate-800 text-[#64748B]">
                    {item.type}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#64748B]">Actual Spent</span>
                  <span className={`font-semibold ${over ? 'text-rose-600' : 'text-[#172B25] dark:text-slate-100'}`}>
                    {formatMoney(item.actual)}
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-[#64748B]">Proposed Cap</span>
                    <span className="font-bold text-[#167D5A]">{formatMoney(item.recommended)}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max={Math.max(10000, Math.round(inputs.monthlyIncome * 0.5))}
                    step="100"
                    value={item.recommended}
                    onChange={(e) => handleAdjustAllocation(item.category, e.target.value)}
                    className="w-full accent-[#167D5A] cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="h-1.5 rounded-full bg-[#F7F9FC] dark:bg-slate-800 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, pctUsed)}%` }}
                      transition={{ duration: 0.45, ease: 'easeOut' }}
                      className={`h-full rounded-full ${over ? 'bg-rose-500' : 'bg-[#167D5A]'}`}
                    />
                  </div>
                  <p className="text-[11px] text-[#64748B]">
                    {over
                      ? `Over cap by ${formatMoney(item.actual - item.recommended)}`
                      : `${formatMoney(Math.max(0, item.recommended - item.actual))} remaining under cap`}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
