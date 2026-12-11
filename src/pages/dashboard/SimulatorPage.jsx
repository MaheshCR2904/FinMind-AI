import React, { useMemo, useRef, useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  BookmarkPlus,
  GitCompare,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { runWhatIfSimulation } from '../../utils/financialCalculations';
import { aiService } from '../../services/aiService';
import { analyticsService } from '../../services/analyticsService';
import { USE_LIVE_BACKEND } from '../../services/apiClient';
import ScenarioSlider from '../../components/simulator/ScenarioSlider';
import ScenarioComparison from '../../components/simulator/ScenarioComparison';
import AIInsightCard from '../../components/common/AIInsightCard';

export default function SimulatorPage() {
  const {
    currentSummary,
    savingsGoal,
    savedScenarios,
    addSavedScenario,
    deleteSavedScenario,
    formatMoney,
    settings,
    theme,
  } = useApp();

  const baseline = useMemo(
    () => ({
      income: currentSummary.income || 30000,
      expenses: currentSummary.totalExpenses || 18000,
      savingsTarget: savingsGoal.monthlyTarget || 8000,
    }),
    [currentSummary, savingsGoal]
  );

  const defaultParams = useMemo(
    () => ({
      monthlyIncome: baseline.income,
      rent: currentSummary.categoryTotals?.Rent || 4000,
      food: currentSummary.categoryTotals?.Food || 3000,
      travel: currentSummary.categoryTotals?.Travel || 2000,
      shopping: currentSummary.categoryTotals?.Shopping || 4500,
      additionalCommitments: 0,
      otherExpenses:
        (currentSummary.categoryTotals?.Education || 3000) +
        (currentSummary.categoryTotals?.Other || 1500),
      savingsTarget: baseline.savingsTarget,
      majorPurchase: 0,
      majorPurchaseMonths: 12,
    }),
    [baseline, currentSummary.categoryTotals]
  );

  const [params, setParams] = useState(defaultParams);
  const [simulationResult, setSimulationResult] = useState(() =>
    runWhatIfSimulation(baseline, defaultParams)
  );
  const [scenarioName, setScenarioName] = useState('');
  const [aiExplanation, setAiExplanation] = useState('');
  const [explaining, setExplaining] = useState(false);
  const [showComparison, setShowComparison] = useState(true);
  const [statusBanner, setStatusBanner] = useState('');
  const [backendSimulation, setBackendSimulation] = useState(null);
  const comparisonRef = useRef(null);

  const handleRun = (customParams = params) => {
    const res = runWhatIfSimulation(baseline, customParams);
    setSimulationResult(res);
    if (USE_LIVE_BACKEND) {
      const simExpenses =
        (Number(customParams.rent) || 0) +
        (Number(customParams.food) || 0) +
        (Number(customParams.travel) || 0) +
        (Number(customParams.shopping) || 0) +
        (Number(customParams.additionalCommitments) || 0) +
        (Number(customParams.otherExpenses) || 0);
      analyticsService
        .simulate({
          monthly_income: Number(customParams.monthlyIncome) || 0,
          monthly_expenses: simExpenses,
          savings_contribution_delta: Math.max(0, (Number(customParams.savingsTarget) || 0) - baseline.savingsTarget),
          major_purchase_amount: Number(customParams.majorPurchase) || 0,
          major_purchase_months: Number(customParams.majorPurchaseMonths) || 12,
        })
        .then((sim) => {
          if (sim) setBackendSimulation(sim);
        })
        .catch(() => {});
    }
  };

  const updateParam = (key, val) => {
    const next = { ...params, [key]: val };
    setParams(next);
    handleRun(next);
  };

  const applyPreset = (type) => {
    let next = { ...defaultParams };
    if (type === 'salary_drop') {
      next.monthlyIncome = Math.round(defaultParams.monthlyIncome * 0.8);
    } else if (type === 'rent_hike') {
      next.rent = defaultParams.rent + 2000;
    } else if (type === 'laptop') {
      next.majorPurchase = 60000;
      next.majorPurchaseMonths = 12;
    } else if (type === 'save_5k') {
      next.savingsTarget = 5000;
      next.shopping = Math.max(1500, defaultParams.shopping - 2000);
    }
    setParams(next);
    handleRun(next);
    setAiExplanation('');
  };

  const handleSaveScenario = async () => {
    const name =
      scenarioName.trim() ||
      `Scenario (${formatMoney(simulationResult.simulated.monthlyBalance)}/mo)`;
    await addSavedScenario({
      id: `sc_${Date.now()}`,
      name,
      description: `Income ${formatMoney(params.monthlyIncome)}, Outflow ${formatMoney(
        simulationResult.simulated.expenses
      )}${params.majorPurchase > 0 ? `, Purchase ${formatMoney(params.majorPurchase)}` : ''}`,
      params: { ...params },
      createdAt: new Date().toISOString().slice(0, 10),
    });
    setScenarioName('');
    setShowComparison(true);
    setStatusBanner('Scenario saved for comparison.');
    setTimeout(() => setStatusBanner(''), 2500);
  };

  const handleAskAI = async () => {
    setExplaining(true);
    try {
      const res = await aiService.explainScenario({
        result: simulationResult,
        currency: settings.currency,
      });
      setAiExplanation(res.explanation);
    } finally {
      setExplaining(false);
    }
  };

  const handleCompareClick = () => {
    setShowComparison(true);
    comparisonRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="space-y-6">
      {/* Header & Presets */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
              What-If Financial Simulator
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              Hypothetical · Does Not Modify Real Records
            </span>
          </div>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            Simulate income, category budgets, and major purchases safely with 6-month and 12-month projections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applyPreset('salary_drop')}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 hover:border-[#167D5A] text-xs font-medium cursor-pointer"
          >
            Salary -20%
          </button>
          <button
            type="button"
            onClick={() => applyPreset('rent_hike')}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 hover:border-[#167D5A] text-xs font-medium cursor-pointer"
          >
            Rent +₹2,000
          </button>
          <button
            type="button"
            onClick={() => applyPreset('laptop')}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 hover:border-[#167D5A] text-xs font-medium cursor-pointer"
          >
            Laptop ₹60,000
          </button>
          <button
            type="button"
            onClick={() => applyPreset('save_5k')}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 hover:border-[#167D5A] text-xs font-medium cursor-pointer"
          >
            Save ₹5,000/mo
          </button>
          <button
            type="button"
            onClick={() => {
              setParams(defaultParams);
              handleRun(defaultParams);
              setAiExplanation('');
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#167D5A] inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 border border-[#167D5A]/30 px-4 py-2.5 text-xs font-semibold text-[#167D5A] dark:text-emerald-300">
          {statusBanner}
        </div>
      )}

      {/* Main Simulator Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Controls Column */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-4 shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
          <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
            Simulation Variables
          </h3>

          <div className="space-y-4">
            <ScenarioSlider
              label="Monthly Income"
              value={params.monthlyIncome}
              min={10000}
              max={100000}
              step={1000}
              formattedValue={formatMoney(params.monthlyIncome)}
              onChange={(v) => updateParam('monthlyIncome', v)}
            />
            <ScenarioSlider
              label="Monthly Rent"
              value={params.rent}
              min={0}
              max={30000}
              step={500}
              formattedValue={formatMoney(params.rent)}
              onChange={(v) => updateParam('rent', v)}
            />
            <ScenarioSlider
              label="Food Expenditure"
              value={params.food}
              min={0}
              max={15000}
              step={250}
              formattedValue={formatMoney(params.food)}
              onChange={(v) => updateParam('food', v)}
            />
            <ScenarioSlider
              label="Travel Expenditure"
              value={params.travel}
              min={0}
              max={12000}
              step={250}
              formattedValue={formatMoney(params.travel)}
              onChange={(v) => updateParam('travel', v)}
            />
            <ScenarioSlider
              label="Shopping Expenditure"
              value={params.shopping}
              min={0}
              max={15000}
              step={250}
              formattedValue={formatMoney(params.shopping)}
              onChange={(v) => updateParam('shopping', v)}
            />
            <ScenarioSlider
              label="Additional Monthly Commitments"
              value={params.additionalCommitments}
              min={0}
              max={20000}
              step={500}
              formattedValue={formatMoney(params.additionalCommitments)}
              onChange={(v) => updateParam('additionalCommitments', v)}
            />
            <ScenarioSlider
              label="Monthly Savings Target"
              value={params.savingsTarget}
              min={0}
              max={25000}
              step={500}
              formattedValue={formatMoney(params.savingsTarget)}
              onChange={(v) => updateParam('savingsTarget', v)}
            />

            <div className="pt-2 border-t border-[#E5EAE7] dark:border-slate-800 space-y-3">
              <ScenarioSlider
                label="Major One-Time Purchase"
                value={params.majorPurchase}
                min={0}
                max={150000}
                step={2500}
                formattedValue={formatMoney(params.majorPurchase)}
                onChange={(v) => updateParam('majorPurchase', v)}
                hint={
                  params.majorPurchase > 0
                    ? `Amortized over ${params.majorPurchaseMonths} months = ${formatMoney(
                        Math.round(params.majorPurchase / params.majorPurchaseMonths)
                      )}/mo`
                    : 'Slide to simulate a laptop, appliance, or course fee'
                }
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-3 border-t border-[#E5EAE7] dark:border-slate-800 space-y-2.5">
            <div className="flex gap-2">
              <input
                type="text"
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                placeholder="Name this scenario..."
                className="flex-1 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-xs focus:outline-none focus:border-[#167D5A]"
              />
              <button
                type="button"
                onClick={handleSaveScenario}
                className="px-3.5 py-2 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save Scenario
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleRun(params)}
                className="py-2.5 px-3 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Run Simulation
              </button>
              <button
                type="button"
                onClick={handleCompareClick}
                className="py-2.5 px-3 rounded-xl bg-white dark:bg-slate-800 border border-[#E5EAE7] dark:border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <GitCompare className="w-3.5 h-3.5" />
                Compare Scenarios
              </button>
              <button
                type="button"
                onClick={handleAskAI}
                disabled={explaining}
                className="py-2.5 px-3 rounded-xl bg-[#172B25] dark:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {explaining ? 'Analyzing...' : 'Ask AI to Explain'}
              </button>
            </div>
          </div>
        </div>

        {/* Results Column */}
        <div className="lg:col-span-7 space-y-5">
          {/* Current vs Simulated Comparison Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Current Financial Situation
              </span>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#64748B]">Monthly Net Balance</span>
                <span className="font-display font-bold text-xl text-[#172B25] dark:text-white">
                  {formatMoney(simulationResult.baseline.monthlyBalance)}
                </span>
              </div>
              <div className="text-xs text-[#64748B] flex justify-between pt-2 border-t border-[#E5EAE7] dark:border-slate-800">
                <span>Income: {formatMoney(simulationResult.baseline.income)}</span>
                <span>Expenses: {formatMoney(simulationResult.baseline.expenses)}</span>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#167D5A]/40 p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#167D5A]">
                  Simulated Situation
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    simulationResult.monthlyDelta >= 0
                      ? 'bg-[#E4F4EB] text-[#167D5A]'
                      : 'bg-rose-50 text-rose-600'
                  }`}
                >
                  {simulationResult.monthlyDelta >= 0 ? '+' : ''}
                  {formatMoney(simulationResult.monthlyDelta)}/mo
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#64748B]">Simulated Net Balance</span>
                <span
                  className={`font-display font-bold text-xl ${
                    simulationResult.simulated.monthlyBalance >= 0
                      ? 'text-[#167D5A] dark:text-emerald-400'
                      : 'text-rose-600'
                  }`}
                >
                  {formatMoney(simulationResult.simulated.monthlyBalance)}
                </span>
              </div>
              <div className="text-xs text-[#64748B] flex justify-between pt-2 border-t border-[#E5EAE7] dark:border-slate-800">
                <span>Outflow: {formatMoney(simulationResult.simulated.expenses)}</span>
                <span>
                  6M: {formatMoney((backendSimulation?.simulated?.six_month_projection ?? simulationResult.simulated.monthlyBalance * 6))} · 12M: {formatMoney((backendSimulation?.simulated?.twelve_month_projection ?? simulationResult.simulated.monthlyBalance * 12))}
                </span>
              </div>
              {backendSimulation?.simulated?.months_to_goal !== null && backendSimulation?.simulated?.months_to_goal !== undefined && (
                <p className="text-[11px] font-medium text-[#167D5A]">
                  Estimated time to active savings goals: ~{backendSimulation.simulated.months_to_goal} month(s)
                  {backendSimulation.simulated.months_saved_on_goal > 0
                    ? ` (${backendSimulation.simulated.months_saved_on_goal} month(s) faster)`
                    : ''}
                </p>
              )}
            </div>
          </div>

          {/* 12-Month Cumulative Projection Chart */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
            <div className="mb-4">
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                12-Month Cumulative Savings Impact
              </h3>
              <p className="text-xs text-[#64748B]">
                Baseline trajectory vs simulated scenario over the next 12 months
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={simulationResult.projectionSeries}
                  margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={theme === 'dark' ? '#1E293B' : '#EEF2F0'}
                    vertical={false}
                  />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => formatMoney(v, { compact: true })}
                  />
                  <Tooltip formatter={(v) => formatMoney(v)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    type="monotone"
                    dataKey="baselineSavings"
                    name="Current Baseline"
                    stroke="#64748B"
                    fill="#64748B"
                    fillOpacity={0.12}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="simulatedSavings"
                    name="Simulated Path"
                    stroke="#167D5A"
                    fill="#167D5A"
                    fillOpacity={0.18}
                    strokeWidth={2.4}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* AI Scenario Analysis Card */}
          {aiExplanation && (
            <AIInsightCard
              title="AI Scenario Analysis"
              badge="AI-Explained Deterministic Result"
              message={aiExplanation}
            />
          )}
        </div>
      </div>

      {/* Saved Scenarios Comparison */}
      {showComparison && (
        <div ref={comparisonRef}>
          <ScenarioComparison
            baseline={baseline}
            scenarios={savedScenarios}
            onLoadScenario={(loadedParams) => {
              setParams(loadedParams);
              handleRun(loadedParams);
              setAiExplanation('');
            }}
            onDeleteScenario={deleteSavedScenario}
          />
        </div>
      )}
    </div>
  );
}
