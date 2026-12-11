import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CalendarClock, Check, Repeat, Sparkles, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { analyticsService } from '../../services/analyticsService';
import { USE_LIVE_BACKEND } from '../../services/apiClient';
import { CATEGORY_COLORS } from '../../utils/financialCalculations';
import LoadingSkeleton from '../../components/common/LoadingSkeleton';

export default function SpendingPatternsPage() {
  const { transactions, formatMoney, theme } = useApp();
  const [patterns, setPatterns] = useState(null);
  const [recurring, setRecurring] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadData = async () => {
    if (!USE_LIVE_BACKEND) return;
    setLoading(true);
    setError('');
    try {
      const [pat, rec] = await Promise.all([
        analyticsService.fetchSpendingPatterns(),
        analyticsService.fetchRecurring(),
      ]);
      if (pat) setPatterns(pat);
      if (rec) setRecurring(rec);
    } catch (err) {
      setError(err.message || 'Could not load spending patterns.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [transactions.length]);

  const handleRecurringAction = async (patternKey, status) => {
    try {
      await analyticsService.setRecurringStatus(patternKey, status);
      const updated = await analyticsService.fetchRecurring();
      if (updated) setRecurring(updated);
    } catch (err) {
      setError(err.message || 'Could not update recurring expense status.');
    }
  };

  const offlineFallback = useMemo(() => {
    const expenses = transactions.filter((t) => t.type === 'expense');
    const catMap = {};
    const dowMap = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 };
    let weekday = 0;
    let weekend = 0;
    expenses.forEach((t) => {
      const amt = Number(t.amount || 0);
      catMap[t.category] = (catMap[t.category] || 0) + amt;
      const d = new Date(t.date);
      if (!Number.isNaN(d.getTime())) {
        const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const name = names[d.getDay()];
        dowMap[name] += amt;
        if (d.getDay() === 0 || d.getDay() === 6) weekend += amt;
        else weekday += amt;
      }
    });
    const total = expenses.reduce((s, t) => s + Number(t.amount || 0), 0);
    const highest = Object.entries(catMap)
      .sort((a, b) => b[1] - a[1])
      .map(([category, amount]) => ({
        category,
        amount,
        share_pct: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0,
      }));
    return {
      patterns: {
        has_data: expenses.length > 0,
        highest_categories: highest.slice(0, 4),
        most_frequent_categories: highest.slice(0, 4).map((h) => ({ category: h.category, count: 1, amount: h.amount })),
        weekday_vs_weekend: { weekday_total: weekday, weekend_total: weekend, weekday_avg: weekday, weekend_avg: weekend },
        day_of_week_breakdown: Object.entries(dowMap).map(([day, amount]) => ({ day, amount })),
        observations: highest[0]
          ? [`${highest[0].category} is your top expense category at ${formatMoney(highest[0].amount)}.`]
          : ['Log expenses to uncover behavioral patterns.'],
      },
      recurring: { total_estimated_monthly: 0, active_count: 0, patterns: [] },
    };
  }, [transactions, formatMoney]);

  const activePatterns = USE_LIVE_BACKEND && patterns ? patterns : offlineFallback.patterns;
  const activeRecurring = USE_LIVE_BACKEND && recurring ? recurring : offlineFallback.recurring;
  const gridStroke = theme === 'dark' ? '#1E293B' : '#EEF2F0';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
          Spending Pattern & Recurring Intelligence
        </h2>
        <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
          Behavioral spending trends, weekday vs weekend habits, and detected recurring commitments.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && !patterns ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          {/* Observations Strip */}
          <div className="rounded-2xl bg-gradient-to-br from-[#E4F4EB]/70 via-white to-white dark:from-emerald-950/40 dark:via-slate-900 dark:to-slate-900 border border-[#167D5A]/20 p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#167D5A]" />
              <h3 className="text-sm font-semibold text-[#172B25] dark:text-slate-100">
                Data-Backed Behavioral Observations
              </h3>
            </div>
            <ul className="space-y-1.5 text-xs text-[#172B25]/90 dark:text-slate-300">
              {(activePatterns.observations || []).map((obs, idx) => (
                <li key={idx}>• {obs}</li>
              ))}
            </ul>
          </div>

          {/* Charts: Day of Week + Weekday vs Weekend */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5">
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                Spending by Day of Week
              </h3>
              <p className="text-xs text-[#64748B] mb-4">Weekly rhythm across Monday–Sunday</p>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activePatterns.day_of_week_breakdown || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => formatMoney(v, { compact: true })} />
                    <Tooltip formatter={(v) => formatMoney(v)} />
                    <Bar dataKey="amount" name="Total Spent" fill="#167D5A" radius={[6, 6, 0, 0]} maxBarSize={30} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-4">
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                Weekday vs Weekend & Top Categories
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#F7F9FC] dark:bg-slate-800/50 p-3.5">
                  <p className="text-[11px] text-[#64748B]">Weekday Total</p>
                  <p className="font-display font-bold text-lg text-[#172B25] dark:text-white mt-0.5">
                    {formatMoney(activePatterns.weekday_vs_weekend?.weekday_total || 0)}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Avg tx: {formatMoney(activePatterns.weekday_vs_weekend?.weekday_avg || 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F7F9FC] dark:bg-slate-800/50 p-3.5">
                  <p className="text-[11px] text-[#64748B]">Weekend Total</p>
                  <p className="font-display font-bold text-lg text-[#167D5A] mt-0.5">
                    {formatMoney(activePatterns.weekday_vs_weekend?.weekend_total || 0)}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    Avg tx: {formatMoney(activePatterns.weekday_vs_weekend?.weekend_avg || 0)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#172B25] dark:text-slate-200">
                  Most Frequent Categories
                </p>
                {(activePatterns.most_frequent_categories || []).slice(0, 4).map((c) => (
                  <div key={c.category} className="flex items-center justify-between text-xs py-1 border-b border-[#E5EAE7]/60 dark:border-slate-800 last:border-none">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[c.category] || '#167D5A' }} />
                      {c.category}
                    </span>
                    <span className="text-[#64748B]">
                      {c.count} entries · <strong className="text-[#172B25] dark:text-slate-100">{formatMoney(c.amount)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recurring Expense Intelligence Section */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5EAE7] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] flex items-center justify-center">
                  <Repeat className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                    Recurring Expense Intelligence
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Detected subscriptions, rent, and utility commitments · Confirm or dismiss patterns (never auto-creates transactions)
                  </p>
                </div>
              </div>

              <div className="text-right">
                <p className="text-[11px] text-[#64748B]">Estimated Monthly Recurring</p>
                <p className="font-display font-bold text-lg text-[#167D5A]">
                  {formatMoney(activeRecurring.total_estimated_monthly || 0)}
                </p>
              </div>
            </div>

            {(!activeRecurring.patterns || activeRecurring.patterns.length === 0) ? (
              <div className="p-8 text-center text-xs text-[#64748B]">
                No recurring bills or subscriptions detected yet. Recurring detection requires at least 2 occurrences across separate months or regular weekly/biweekly intervals.
              </div>
            ) : (
              <div className="divide-y divide-[#E5EAE7]/70 dark:divide-slate-800">
                {activeRecurring.patterns.map((p) => (
                  <div
                    key={p.pattern_key}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      p.status === 'dismissed' ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-[#172B25] dark:text-white">
                          {p.title}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-[#F7F9FC] dark:bg-slate-800 text-[#64748B]">
                          {p.category} · {p.cadence}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                            p.status === 'confirmed'
                              ? 'bg-[#E4F4EB] text-[#167D5A]'
                              : p.status === 'dismissed'
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-sky-50 text-sky-700'
                          }`}
                        >
                          {p.status}
                        </span>
                        {p.amount_changed && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700">
                            <AlertCircle className="w-3 h-3" />
                            Amount changed ({p.amount_change_diff > 0 ? '+' : ''}
                            {formatMoney(p.amount_change_diff)})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#64748B] inline-flex items-center gap-2">
                        <CalendarClock className="w-3.5 h-3.5" />
                        {p.occurrences} occurrences · Last: {p.last_date} · Next expected: {p.next_expected_date}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="font-display font-bold text-sm text-[#172B25] dark:text-white">
                          {formatMoney(p.estimated_monthly_cost)}/mo
                        </p>
                        <p className="text-[11px] text-[#64748B]">Latest: {formatMoney(p.latest_amount)}</p>
                      </div>

                      {USE_LIVE_BACKEND && (
                        <div className="flex items-center gap-1">
                          {p.status !== 'confirmed' && (
                            <button
                              type="button"
                              onClick={() => handleRecurringAction(p.pattern_key, 'confirmed')}
                              title="Confirm recurring expense"
                              className="px-2.5 py-1.5 rounded-lg bg-[#E4F4EB] text-[#167D5A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Confirm
                            </button>
                          )}
                          {p.status !== 'dismissed' && (
                            <button
                              type="button"
                              onClick={() => handleRecurringAction(p.pattern_key, 'dismissed')}
                              title="Dismiss pattern"
                              className="px-2.5 py-1.5 rounded-lg border border-[#E5EAE7] dark:border-slate-700 text-[#64748B] hover:text-rose-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                              Dismiss
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
