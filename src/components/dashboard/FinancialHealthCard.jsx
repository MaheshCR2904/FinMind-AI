import React from 'react';
import { Activity, CheckCircle2, Info, Sparkles, TrendingUp } from 'lucide-react';

export default function FinancialHealthCard({ health, loading = false, onRefresh }) {
  const hasData = health?.has_data;
  const score = health?.score;
  const category = health?.category || 'Insufficient Data';

  const badgeClass =
    score >= 80
      ? 'bg-[#E4F4EB] text-[#167D5A] dark:bg-emerald-950/70 dark:text-emerald-300'
      : score >= 65
      ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
      : score >= 45
      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
      : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300';

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 shadow-[0_2px_12px_rgba(23,43,37,0.03)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/70 text-[#167D5A] dark:text-emerald-400 flex items-center justify-center">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-display font-bold text-base text-[#172B25] dark:text-slate-100">
              AI Financial Health Score
            </h3>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Explainable score grounded in verified savings rate, budget, consistency & goals
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${hasData ? badgeClass : 'bg-slate-100 dark:bg-slate-800 text-[#64748B]'}`}>
            {category}
          </span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-2.5 py-1 rounded-lg border border-[#E5EAE7] dark:border-slate-700 text-[11px] font-semibold text-[#167D5A] hover:bg-[#E4F4EB]/50 cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Updating...' : 'Recalculate'}
            </button>
          )}
        </div>
      </div>

      {!hasData ? (
        <div className="rounded-xl bg-[#F7F9FC] dark:bg-slate-800/50 border border-[#E5EAE7] dark:border-slate-800 p-4 text-xs text-[#64748B] dark:text-slate-300 space-y-2">
          <p className="font-medium text-[#172B25] dark:text-slate-100">
            {health?.explanation || 'Add your monthly income, budget, or transactions to compute your score.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Score Circle & Explanation */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center gap-4">
              <div className="h-20 w-20 rounded-2xl bg-gradient-to-br from-[#167D5A] to-[#0F5A40] text-white flex flex-col items-center justify-center shrink-0 shadow-sm">
                <span className="font-display font-bold text-2xl leading-none">{score}</span>
                <span className="text-[10px] opacity-85 mt-1">/ 100</span>
              </div>
              <div className="text-xs text-[#64748B] dark:text-slate-300 leading-relaxed">
                {health.explanation}
              </div>
            </div>

            {health.positive_habits?.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#167D5A]">
                  Positive Habits
                </p>
                {health.positive_habits.map((habit, i) => (
                  <p key={i} className="text-xs text-[#172B25] dark:text-slate-200 flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#167D5A] shrink-0 mt-0.5" />
                    <span>{habit}</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Factor Breakdown Bars */}
          <div className="lg:col-span-4 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              Score Breakdown
            </p>
            {(health.breakdown || []).map((item) => {
              const pct = item.max_score > 0 ? Math.min(100, Math.round((item.score / item.max_score) * 100)) : 0;
              return (
                <div key={item.factor} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#172B25] dark:text-slate-200">{item.factor}</span>
                    <span className="font-semibold text-[#167D5A]">
                      {item.score} / {item.max_score}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#F7F9FC] dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#167D5A] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#64748B]">{item.detail}</p>
                </div>
              );
            })}
          </div>

          {/* Improvement Areas & Next Steps */}
          <div className="lg:col-span-3 rounded-xl bg-[#F7F9FC] dark:bg-slate-800/40 border border-[#E5EAE7] dark:border-slate-800 p-3.5 space-y-2.5">
            {health.improvement_areas?.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400 flex items-center gap-1">
                  <Info className="w-3 h-3" />
                  Focus Areas
                </p>
                <ul className="mt-1 space-y-1 text-xs text-[#64748B] dark:text-slate-300">
                  {health.improvement_areas.map((area, i) => (
                    <li key={i}>• {area}</li>
                  ))}
                </ul>
              </div>
            )}
            {health.recommended_next_steps?.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#167D5A] flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" />
                  Next Steps
                </p>
                <ul className="mt-1 space-y-1 text-xs text-[#172B25] dark:text-slate-200">
                  {health.recommended_next_steps.map((step, i) => (
                    <li key={i} className="flex items-start gap-1">
                      <Sparkles className="w-3 h-3 text-[#167D5A] shrink-0 mt-0.5" />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
