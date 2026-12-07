import React from 'react';
import { Target, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export default function SavingsProgressCard({ onAdjust }) {
  const { savingsGoal, formatMoney } = useApp();
  const target = Math.max(1, savingsGoal.monthlyTarget);
  const allocated = savingsGoal.monthlyAllocated;
  const pct = Math.min(100, Math.round((allocated / target) * 100));
  const corpusPct = Math.min(
    100,
    Math.round((savingsGoal.existingSavings / Math.max(1, savingsGoal.targetCorpus)) * 100)
  );

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 shadow-[0_2px_12px_rgba(23,43,37,0.03)] flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/70 text-[#167D5A] dark:text-emerald-400 flex items-center justify-center">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#172B25] dark:text-slate-100">
                Savings Progress
              </h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400">{savingsGoal.goalName}</p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300">
            {pct}% monthly
          </span>
        </div>

        {/* Monthly goal progress bar */}
        <div className="mt-5 space-y-2">
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-[#64748B] dark:text-slate-400">Monthly Allocation</span>
            <span className="font-semibold text-[#172B25] dark:text-slate-100">
              {formatMoney(allocated)}{' '}
              <span className="font-normal text-[#64748B]">/ {formatMoney(target)}</span>
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#F7F9FC] dark:bg-slate-800 overflow-hidden border border-[#E5EAE7] dark:border-slate-700">
            <div
              className="h-full rounded-full bg-[#167D5A] transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-slate-400">
            {allocated >= target
              ? 'Monthly savings target achieved!'
              : `${formatMoney(target - allocated)} more needed this month to reach your monthly goal.`}
          </p>
        </div>

        {/* Existing Reserve Corpus */}
        <div className="mt-4 pt-4 border-t border-[#E5EAE7] dark:border-slate-800 space-y-2">
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-[#64748B] dark:text-slate-400">Existing Savings Reserve</span>
            <span className="font-semibold text-[#172B25] dark:text-slate-100">
              {formatMoney(savingsGoal.existingSavings)}{' '}
              <span className="font-normal text-[#64748B]">/ {formatMoney(savingsGoal.targetCorpus)}</span>
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#F7F9FC] dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500/80 transition-all duration-500"
              style={{ width: `${corpusPct}%` }}
            />
          </div>
        </div>
      </div>

      {onAdjust && (
        <button
          type="button"
          onClick={onAdjust}
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#167D5A] dark:text-emerald-400 hover:underline cursor-pointer"
        >
          Optimize in AI Budget Studio
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
