import React from 'react';
import { ArrowRight, ShieldCheck, Wallet, PiggyBank, Layers } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export default function FinancialDigitalTwin({ twin }) {
  const { formatMoney } = useApp();
  const income = Math.max(1, twin.monthlyIncome);

  const flowNodes = [
    {
      label: 'Essential Expenses',
      desc: 'Rent, Groceries, Education',
      value: twin.essentialExpenses,
      pct: Math.round((twin.essentialExpenses / income) * 100),
      color: 'bg-[#172B25] dark:bg-slate-400',
      badge: 'Core Need',
    },
    {
      label: 'Discretionary Expenses',
      desc: 'Shopping, Travel, Dining',
      value: twin.discretionaryExpenses,
      pct: Math.round((twin.discretionaryExpenses / income) * 100),
      color: 'bg-amber-500',
      badge: 'Lifestyle',
    },
    {
      label: 'Financial Commitments',
      desc: 'Utilities & Recurring EMIs',
      value: twin.financialCommitments,
      pct: Math.round((twin.financialCommitments / income) * 100),
      color: 'bg-sky-500',
      badge: 'Obligation',
    },
    {
      label: 'Monthly Savings Allocation',
      desc: 'SIP & Goal Transfers',
      value: twin.monthlySavingsAllocation,
      pct: Math.round((twin.monthlySavingsAllocation / income) * 100),
      color: 'bg-[#167D5A]',
      badge: 'Wealth Flow',
    },
    {
      label: 'Remaining Unallocated Cash',
      desc: 'Flexible Monthly Buffer',
      value: twin.unallocatedCash,
      pct: Math.max(0, Math.round((twin.unallocatedCash / income) * 100)),
      color: twin.unallocatedCash >= 0 ? 'bg-emerald-400' : 'bg-rose-500',
      badge: twin.unallocatedCash >= 0 ? 'Surplus' : 'Deficit',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Connected Flow Topology */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 sm:p-6 shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
              Connected Monthly Cash-Flow Architecture
            </h3>
            <p className="text-xs text-[#64748B]">
              Every rupee from your {formatMoney(twin.monthlyIncome)} monthly inflow routed without double-counting
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            Twin Health Score: {twin.healthScore}/100
          </span>
        </div>

        {/* Visual Proportional Flow Bar */}
        <div className="mb-6">
          <div className="flex h-3.5 w-full rounded-full overflow-hidden bg-[#F7F9FC] dark:bg-slate-800 border border-[#E5EAE7] dark:border-slate-700">
            {flowNodes
              .filter((n) => n.value > 0)
              .map((n) => (
                <div
                  key={n.label}
                  className={`${n.color} transition-all duration-500`}
                  style={{ width: `${Math.max(2, (n.value / income) * 100)}%` }}
                  title={`${n.label}: ${formatMoney(n.value)} (${n.pct}%)`}
                />
              ))}
          </div>
        </div>

        {/* Source -> Nodes Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Source Inflow Node */}
          <div className="lg:col-span-3 rounded-2xl border-2 border-[#167D5A] bg-[#E4F4EB]/40 dark:bg-emerald-950/30 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#167D5A] dark:text-emerald-300">
              <Wallet className="w-4 h-4" />
              Monthly Inflow
            </div>
            <p className="font-display font-extrabold text-2xl text-[#172B25] dark:text-white">
              {formatMoney(twin.monthlyIncome)}
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
              Total Outflow: {formatMoney(twin.totalMonthlyOutflow)} · Available:{' '}
              {formatMoney(twin.availableMonthlyBalance)}
            </p>
          </div>

          <div className="hidden lg:flex lg:col-span-1 justify-center text-[#167D5A]">
            <ArrowRight className="w-6 h-6" />
          </div>

          {/* Destination Flow Nodes */}
          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {flowNodes.map((node) => (
              <div
                key={node.label}
                className="rounded-xl border border-[#E5EAE7] dark:border-slate-800 bg-[#F7F9FC]/70 dark:bg-slate-800/40 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#172B25] dark:text-slate-200">
                    <span className={`h-2 w-2 rounded-full ${node.color}`} />
                    {node.badge}
                  </span>
                  <span className="text-[11px] font-medium text-[#64748B]">{node.pct}%</span>
                </div>
                <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">{node.label}</p>
                <p
                  className={`font-display font-bold text-base ${
                    node.value < 0 ? 'text-rose-600' : 'text-[#172B25] dark:text-white'
                  }`}
                >
                  {formatMoney(node.value)}
                </p>
                <p className="text-[10px] text-[#64748B]">{node.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Strict Separation Card: Stock vs Flow */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#167D5A] mb-2">
            <PiggyBank className="w-4 h-4" />
            Existing Savings (Accumulated Reserve)
          </div>
          <p className="font-display font-bold text-2xl text-[#172B25] dark:text-white">
            {formatMoney(twin.existingSavings)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Provides <strong>{twin.emergencyRunwayMonths} months</strong> of expense runway. Kept separate from monthly income flow.
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#167D5A] mb-2">
            <Layers className="w-4 h-4" />
            Monthly Savings Allocation (Flow)
          </div>
          <p className="font-display font-bold text-2xl text-[#172B25] dark:text-white">
            {formatMoney(twin.monthlySavingsAllocation)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            {twin.goalAttainmentPct}% of your {formatMoney(twin.savingsGoalTarget)} monthly goal.
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-600 mb-2">
            <Wallet className="w-4 h-4" />
            12-Month Projected Reserve
          </div>
          <p className="font-display font-bold text-2xl text-[#172B25] dark:text-white">
            {formatMoney(twin.projectedAnnualSavings)}
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Existing reserve + 12 × monthly savings allocation.
          </p>
        </div>
      </div>
    </div>
  );
}
