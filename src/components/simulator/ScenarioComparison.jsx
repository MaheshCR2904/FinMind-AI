import React from 'react';
import { Trash2, ArrowUpRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { runWhatIfSimulation } from '../../utils/financialCalculations';

export default function ScenarioComparison({ baseline, scenarios, onLoadScenario, onDeleteScenario }) {
  const { formatMoney } = useApp();

  if (!scenarios || scenarios.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#E5EAE7] dark:border-slate-700 p-6 text-center text-xs text-[#64748B]">
        No saved scenarios yet. Adjust the sliders and click &ldquo;Save Scenario&rdquo; to compare options side-by-side.
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 overflow-hidden shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
      <div className="px-5 py-4 border-b border-[#E5EAE7] dark:border-slate-800">
        <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
          Saved Scenario Comparison
        </h3>
        <p className="text-xs text-[#64748B]">
          Deterministic comparison against your current baseline ({formatMoney(baseline.income - baseline.expenses)}/mo surplus)
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E5EAE7] dark:border-slate-800 text-[11px] uppercase tracking-wider text-[#64748B]">
              <th className="py-3 px-4">Scenario</th>
              <th className="py-3 px-4 text-right">Income</th>
              <th className="py-3 px-4 text-right">Monthly Outflow</th>
              <th className="py-3 px-4 text-right">Net Balance / mo</th>
              <th className="py-3 px-4 text-right">12M Impact</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5EAE7]/70 dark:divide-slate-800">
            {scenarios.map((sc) => {
              const res = runWhatIfSimulation(baseline, sc.params);
              return (
                <tr key={sc.id} className="hover:bg-[#F7F9FC]/70 dark:hover:bg-slate-800/40">
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-[#172B25] dark:text-slate-100">{sc.name}</p>
                    <p className="text-[11px] text-[#64748B] truncate max-w-[240px]">{sc.description}</p>
                  </td>
                  <td className="py-3.5 px-4 text-right font-medium">{formatMoney(res.simulated.income)}</td>
                  <td className="py-3.5 px-4 text-right font-medium">{formatMoney(res.simulated.expenses)}</td>
                  <td
                    className={`py-3.5 px-4 text-right font-bold ${
                      res.simulated.monthlyBalance >= 0 ? 'text-[#167D5A]' : 'text-rose-600'
                    }`}
                  >
                    {formatMoney(res.simulated.monthlyBalance)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-semibold">
                    {formatMoney(res.simulated.projected12M)}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onLoadScenario(sc.params)}
                        className="px-2.5 py-1 rounded-lg bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        Load
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteScenario(sc.id)}
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-600 cursor-pointer"
                        title="Delete scenario"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
