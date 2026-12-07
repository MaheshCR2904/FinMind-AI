import React from 'react';
import { Sparkles, ArrowUpRight } from 'lucide-react';

export default function AIInsightCard({
  title = 'AI Financial Insight',
  badge = 'AI-Generated Insight',
  message,
  actionLabel,
  onAction,
  variant = 'default',
  className = '',
}) {
  return (
    <div
      className={`rounded-2xl border border-[#167D5A]/20 dark:border-emerald-700/40 bg-gradient-to-br from-[#E4F4EB]/70 via-white to-white dark:from-emerald-950/40 dark:via-slate-900 dark:to-slate-900 p-5 shadow-[0_2px_10px_rgba(23,43,37,0.03)] ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl bg-[#167D5A] text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-[#172B25] dark:text-slate-100">{title}</h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-[#E4F4EB] dark:bg-emerald-900/60 text-[#167D5A] dark:text-emerald-300 border border-[#167D5A]/15">
                {badge}
              </span>
            </div>
          </div>
        </div>
      </div>

      <p className="mt-3 text-sm text-[#172B25]/90 dark:text-slate-300 leading-relaxed">
        {message}
      </p>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#167D5A] dark:text-emerald-400 hover:underline cursor-pointer"
        >
          {actionLabel}
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
