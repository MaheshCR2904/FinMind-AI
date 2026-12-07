import React from 'react';

export default function ReportCard({ title, value, subtitle, highlight = false }) {
  return (
    <div
      className={`rounded-2xl border p-5 ${
        highlight
          ? 'border-[#167D5A]/30 bg-[#E4F4EB]/50 dark:bg-emerald-950/30'
          : 'border-[#E5EAE7] dark:border-slate-800 bg-white dark:bg-slate-900'
      }`}
    >
      <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">{title}</p>
      <p
        className={`font-display font-bold text-2xl mt-1.5 ${
          highlight ? 'text-[#167D5A] dark:text-emerald-400' : 'text-[#172B25] dark:text-white'
        }`}
      >
        {value}
      </p>
      {subtitle && <p className="text-xs text-[#64748B] mt-1">{subtitle}</p>}
    </div>
  );
}
