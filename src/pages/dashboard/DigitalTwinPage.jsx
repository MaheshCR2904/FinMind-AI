import React, { useEffect, useState } from 'react';
import { RefreshCw, Save, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { aiService } from '../../services/aiService';
import FinancialDigitalTwin from '../../components/twin/FinancialDigitalTwin';
import AIInsightCard from '../../components/common/AIInsightCard';

export default function DigitalTwinPage() {
  const { twinProfile, updateTwinProfile, digitalTwinState, settings, currentSummary, savingsGoal } =
    useApp();

  const [form, setForm] = useState(twinProfile);
  const [explanation, setExplanation] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    setForm(twinProfile);
  }, [twinProfile]);

  useEffect(() => {
    let active = true;
    aiService
      .explainDigitalTwin({ twin: digitalTwinState, currency: settings.currency })
      .then((res) => {
        if (active) setExplanation(res.explanation);
      });
    return () => {
      active = false;
    };
  }, [digitalTwinState, settings.currency]);

  const handleChange = (field, value) => {
    const next = { ...form, [field]: Math.max(0, Number(value) || 0) };
    setForm(next);
    updateTwinProfile(next);
  };

  const syncFromLedger = () => {
    const essential =
      (currentSummary.categoryTotals?.Rent || 0) +
      (currentSummary.categoryTotals?.Food || 0) +
      (currentSummary.categoryTotals?.Education || 0) +
      (currentSummary.categoryTotals?.Bills || 0) +
      (currentSummary.categoryTotals?.Healthcare || 0);
    const discretionary =
      (currentSummary.categoryTotals?.Shopping || 0) +
      (currentSummary.categoryTotals?.Travel || 0) +
      (currentSummary.categoryTotals?.Entertainment || 0);
    const commitments = currentSummary.categoryTotals?.Other || 0;

    const synced = {
      ...form,
      monthlyIncome: currentSummary.income,
      essentialExpenses: essential,
      discretionaryExpenses: discretionary,
      financialCommitments: commitments,
      monthlySavingsAllocation: savingsGoal.monthlyAllocated,
      savingsGoalTarget: savingsGoal.monthlyTarget,
      existingSavings: savingsGoal.existingSavings,
    };
    setForm(synced);
    updateTwinProfile(synced);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2200);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
            Financial Digital Twin
          </h2>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            A live virtual mirror of your income, commitments, reserves, and unallocated monthly cash.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {savedBanner && (
            <span className="text-xs font-semibold text-[#167D5A] bg-[#E4F4EB] px-3 py-1.5 rounded-full">
              Synced with December Ledger
            </span>
          )}
          <button
            type="button"
            onClick={syncFromLedger}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 hover:border-[#167D5A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#167D5A]" />
            Sync From Ledger
          </button>
        </div>
      </div>

      {/* Digital Twin Flow & Reserves */}
      <FinancialDigitalTwin twin={digitalTwinState} />

      {/* Understand Your Financial Position + Editable Twin Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 space-y-4">
          <AIInsightCard
            title="Understand Your Financial Position"
            badge="AI Twin Interpretation"
            message={
              explanation ||
              'Analyzing your cash-flow routing, emergency runway, and savings allocation...'
            }
          />

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-3">
            <h4 className="font-display font-bold text-sm text-[#172B25] dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#167D5A]" />
              Accounting Integrity Guarantee
            </h4>
            <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
              Your Digital Twin enforces strict separation between <strong>Existing Savings</strong>{' '}
              (accumulated balance sheet reserve) and <strong>Monthly Cash Flow</strong> (Income =
              Expenses + Monthly Savings Allocation + Unallocated Cash). Nothing is ever double-counted.
            </p>
          </div>
        </div>

        {/* Editable Financial Profile */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                Editable Financial Profile
              </h3>
              <p className="text-xs text-[#64748B]">
                Adjust any parameter to update your Digital Twin in real time
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#167D5A]">
              <Save className="w-3.5 h-3.5" /> Auto-saved
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { key: 'monthlyIncome', label: 'Monthly Income (₹)' },
              { key: 'existingSavings', label: 'Existing Savings Reserve (₹)' },
              { key: 'essentialExpenses', label: 'Essential Expenses (₹)' },
              { key: 'discretionaryExpenses', label: 'Discretionary Expenses (₹)' },
              { key: 'financialCommitments', label: 'Financial Commitments (₹)' },
              { key: 'monthlySavingsAllocation', label: 'Monthly Savings Allocation (₹)' },
              { key: 'savingsGoalTarget', label: 'Monthly Savings Goal (₹)' },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-xs font-medium text-[#64748B] dark:text-slate-400 mb-1">
                  {field.label}
                </label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={form[field.key]}
                  onChange={(e) => handleChange(field.key, e.target.value)}
                  className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm font-semibold text-[#172B25] dark:text-slate-100 focus:outline-none focus:border-[#167D5A]"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
