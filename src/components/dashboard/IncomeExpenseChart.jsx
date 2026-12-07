import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import { useApp } from '../../context/AppContext';

export default function IncomeExpenseChart({ mode = 'bar' }) {
  const { trendSeries, formatMoney, theme } = useApp();
  const gridColor = theme === 'dark' ? '#1E293B' : '#EEF2F0';
  const tickColor = theme === 'dark' ? '#94A3B8' : '#64748B';

  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-lg text-xs">
        <p className="font-semibold text-[#172B25] dark:text-slate-100 mb-1.5">{label} 2026</p>
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4 py-0.5">
            <span className="flex items-center gap-1.5 text-[#64748B] dark:text-slate-300">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
              {entry.name}
            </span>
            <span className="font-semibold text-[#172B25] dark:text-slate-100">
              {formatMoney(entry.value)}
            </span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        {mode === 'area' ? (
          <AreaChart data={trendSeries} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
            <defs>
              <linearGradient id="finIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#167D5A" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#167D5A" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="finExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.18} />
                <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
            <XAxis dataKey="month" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fill: tickColor, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatMoney(v, { compact: true })}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            <Area
              type="monotone"
              dataKey="expenses"
              name="Expenses"
              stroke="#0EA5E9"
              strokeWidth={2.2}
              fill="url(#finExpenseGrad)"
            />
            <Area
              type="monotone"
              dataKey="savings"
              name="Net Surplus"
              stroke="#167D5A"
              strokeWidth={2.2}
              fill="url(#finIncomeGrad)"
            />
          </AreaChart>
        ) : (
          <BarChart data={trendSeries} margin={{ top: 8, right: 12, left: -10, bottom: 0 }} barGap={6}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
            <XAxis dataKey="month" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis
              tick={{ fill: tickColor, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatMoney(v, { compact: true })}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="income" name="Income" fill="#167D5A" radius={[6, 6, 0, 0]} maxBarSize={26} />
            <Bar dataKey="expenses" name="Expenses" fill="#94A3B8" radius={[6, 6, 0, 0]} maxBarSize={26} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
