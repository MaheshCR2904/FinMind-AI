import React from 'react';
import {
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { useApp } from '../../context/AppContext';

export default function ForecastChart({ chartSeries }) {
  const { formatMoney, theme } = useApp();

  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    const row = payload[0]?.payload;
    return (
      <div className="rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 shadow-lg text-xs space-y-1">
        <p className="font-semibold text-[#172B25] dark:text-white">{label}</p>
        {row?.actual !== null && row?.actual !== undefined && (
          <p className="text-[#64748B]">
            Actual Spend: <strong className="text-[#172B25] dark:text-white">{formatMoney(row.actual)}</strong>
          </p>
        )}
        {row?.forecast !== null && row?.forecast !== undefined && (
          <>
            <p className="text-[#167D5A]">
              Predicted Point: <strong>{formatMoney(row.forecast)}</strong>
            </p>
            <p className="text-[11px] text-[#64748B]">
              Estimated Range: {formatMoney(row.rangeLow)} – {formatMoney(row.rangeHigh)}
            </p>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chartSeries} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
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
          <Tooltip content={<CustomTooltip />} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar
            dataKey="actual"
            name="Historical Spend (Actual)"
            fill="#172B25"
            radius={[6, 6, 0, 0]}
            maxBarSize={28}
          />
          <Bar
            dataKey="forecast"
            name="Next-Month Forecast (Estimate)"
            fill="#167D5A"
            radius={[6, 6, 0, 0]}
            maxBarSize={28}
          />
          <Line
            type="monotone"
            dataKey="rangeHigh"
            name="Upper Bound (Estimate)"
            stroke="#F59E0B"
            strokeDasharray="4 4"
            dot={{ r: 4 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
