import React from 'react';
import { motion } from 'framer-motion';
import { TrendingDown, TrendingUp } from 'lucide-react';

export default function FinancialSummaryCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trendLabel,
  trendDirection = 'up',
  accentColor = 'emerald',
  delay = 0,
}) {
  const accentStyles = {
    emerald: 'bg-[#E4F4EB] text-[#167D5A] dark:bg-emerald-950/70 dark:text-emerald-400',
    slate: 'bg-slate-100 text-[#172B25] dark:bg-slate-800 dark:text-slate-200',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400',
    sky: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay }}
      whileHover={{ y: -2 }}
      className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 shadow-[0_2px_12px_rgba(23,43,37,0.03)] hover:shadow-[0_6px_20px_rgba(23,43,37,0.06)] transition-shadow"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">{title}</p>
          <p className="text-2xl font-display font-bold tracking-tight text-[#172B25] dark:text-slate-50">
            {value}
          </p>
        </div>
        {Icon && (
          <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${accentStyles[accentColor] || accentStyles.emerald}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>

      {(subtitle || trendLabel) && (
        <div className="mt-3.5 pt-3 border-t border-[#E5EAE7]/70 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
          {trendLabel ? (
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                trendDirection === 'up'
                  ? 'text-[#167D5A] dark:text-emerald-400'
                  : trendDirection === 'down'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-[#64748B] dark:text-slate-400'
              }`}
            >
              {trendDirection === 'up' && <TrendingUp className="w-3.5 h-3.5" />}
              {trendDirection === 'down' && <TrendingDown className="w-3.5 h-3.5" />}
              {trendLabel}
            </span>
          ) : (
            <span />
          )}
          {subtitle && (
            <span className="text-[#64748B] dark:text-slate-400 truncate">{subtitle}</span>
          )}
        </div>
      )}
    </motion.div>
  );
}
