import React from 'react';
import { Edit2, Trash2, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CATEGORY_COLORS } from '../../utils/financialCalculations';
import { formatShortDate } from '../../utils/formatters';
import EmptyState from '../common/EmptyState';

export default function TransactionTable({
  transactions,
  onEdit,
  onDelete,
  compact = false,
  onAddFirst,
}) {
  const { formatMoney } = useApp();

  if (!transactions || transactions.length === 0) {
    return (
      <EmptyState
        title="No matching transactions"
        description="No ledger records match your current search or filter criteria."
        actionLabel={onAddFirst ? 'Add Transaction' : undefined}
        onAction={onAddFirst}
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-[#E5EAE7] dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
            <th className="py-3 px-4">Transaction</th>
            <th className="py-3 px-4">Category</th>
            <th className="py-3 px-4">Date</th>
            {!compact && <th className="py-3 px-4 hidden md:table-cell">Method</th>}
            <th className="py-3 px-4 text-right">Amount</th>
            {(onEdit || onDelete) && <th className="py-3 px-4 text-right">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E5EAE7]/70 dark:divide-slate-800/80 text-sm">
          {transactions.map((tx) => {
            const isIncome = tx.type === 'income';
            const isTransfer = tx.type === 'transfer';
            const badgeColor = CATEGORY_COLORS[tx.category] || '#64748B';
            const sourceLabel =
              tx.source === 'account_aggregator'
                ? 'AA Sync'
                : tx.source === 'statement_import'
                ? 'Statement'
                : null;
            return (
              <tr
                key={tx.id}
                className="group hover:bg-[#F7F9FC]/80 dark:hover:bg-slate-800/40 transition-colors"
              >
                <td className="py-3.5 px-4">
                  <div className="flex items-center gap-3">
                    <div
                      className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                        isIncome
                          ? 'bg-[#E4F4EB] text-[#167D5A] dark:bg-emerald-950/60 dark:text-emerald-400'
                          : 'bg-slate-100 text-[#172B25] dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {isIncome ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-medium text-[#172B25] dark:text-slate-100 truncate">
                          {tx.title}
                        </p>
                        {sourceLabel && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300">
                            {sourceLabel}
                          </span>
                        )}
                      </div>
                      {!compact && tx.notes && (
                        <p className="text-xs text-[#64748B] dark:text-slate-400 truncate max-w-[240px]">
                          {tx.notes}
                        </p>
                      )}
                    </div>
                  </div>
                </td>

                <td className="py-3.5 px-4">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border"
                    style={{
                      backgroundColor: `${badgeColor}14`,
                      borderColor: `${badgeColor}30`,
                      color: badgeColor,
                    }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: badgeColor }} />
                    {isIncome ? tx.category || 'Income' : isTransfer ? 'Transfer' : tx.category}
                  </span>
                </td>

                <td className="py-3.5 px-4 text-xs text-[#64748B] dark:text-slate-400 whitespace-nowrap">
                  {formatShortDate(tx.date)}
                </td>

                {!compact && (
                  <td className="py-3.5 px-4 text-xs text-[#64748B] dark:text-slate-400 hidden md:table-cell">
                    {tx.paymentMethod || 'UPI'}
                  </td>
                )}

                <td
                  className={`py-3.5 px-4 text-right font-semibold whitespace-nowrap ${
                    isIncome
                      ? 'text-[#167D5A] dark:text-emerald-400'
                      : isTransfer
                      ? 'text-[#64748B]'
                      : 'text-[#172B25] dark:text-slate-100'
                  }`}
                >
                  {isIncome ? '+' : isTransfer ? '' : '-'}
                  {formatMoney(tx.amount)}
                </td>

                {(onEdit || onDelete) && (
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {onEdit && (
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          title="Edit transaction"
                          className="p-1.5 rounded-lg text-[#64748B] hover:text-[#167D5A] hover:bg-[#E4F4EB]/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          onClick={() => onDelete(tx.id)}
                          title="Delete transaction"
                          className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
