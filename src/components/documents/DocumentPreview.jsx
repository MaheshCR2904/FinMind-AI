import React from 'react';
import { AlertTriangle, CheckCircle2, FileText, Import } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EXPENSE_CATEGORIES } from '../../utils/financialCalculations';
import AIInsightCard from '../common/AIInsightCard';

export default function DocumentPreview({
  documentItem,
  onToggleRow,
  onChangeCategory,
  onImportSelected,
  importedSuccess,
}) {
  const { formatMoney } = useApp();

  if (!documentItem) return null;

  const selectedCount = documentItem.extractedTransactions.filter((t) => t.selected).length;

  return (
    <div className="space-y-5">
      {/* File Metadata Preview Header */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                {documentItem.fileName}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E4F4EB] text-[#167D5A]">
                {documentItem.fileType} · {documentItem.fileSize}
              </span>
            </div>
            <p className="text-xs text-[#64748B] mt-0.5">
              Uploaded {documentItem.uploadedAt} · Status:{' '}
              <strong className="text-[#167D5A]">{documentItem.status}</strong>
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={onImportSelected}
          className="px-4 py-2.5 rounded-xl bg-[#167D5A] hover:bg-[#126649] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <Import className="w-4 h-4" />
          Import Transactions ({selectedCount})
        </button>
      </div>

      {importedSuccess && (
        <div className="rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 border border-[#167D5A]/30 px-4 py-3 text-xs font-semibold text-[#167D5A] dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {importedSuccess}
        </div>
      )}

      {/* AI-Generated Document Summary */}
      <AIInsightCard
        title="AI-Generated Document Summary"
        badge="Document Intelligence"
        message={documentItem.summary}
      />

      {/* Extracted Transaction Review Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 overflow-hidden shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
        <div className="px-5 py-4 border-b border-[#E5EAE7] dark:border-slate-800 flex items-center justify-between">
          <div>
            <h4 className="font-display font-bold text-sm text-[#172B25] dark:text-white">
              Extracted Transactions (Review Before Import)
            </h4>
            <p className="text-xs text-[#64748B]">
              Verify categories and uncheck any flagged duplicates before importing into your ledger.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5EAE7] dark:border-slate-800 text-[11px] uppercase tracking-wider text-[#64748B]">
                <th className="py-3 px-4">Import</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Merchant / Description</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Status / Confidence</th>
                <th className="py-3 px-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAE7]/70 dark:divide-slate-800">
              {documentItem.extractedTransactions.map((row) => (
                <tr
                  key={row.id}
                  className={
                    row.isDuplicate
                      ? 'bg-amber-50/50 dark:bg-amber-950/20'
                      : 'hover:bg-[#F7F9FC]/70 dark:hover:bg-slate-800/40'
                  }
                >
                  <td className="py-3 px-4">
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={() => onToggleRow(row.id)}
                      className="rounded border-[#E5EAE7] text-[#167D5A] focus:ring-[#167D5A] cursor-pointer"
                    />
                  </td>
                  <td className="py-3 px-4 text-[#64748B] whitespace-nowrap">{row.date}</td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#172B25] dark:text-slate-100">{row.title}</p>
                    {row.isDuplicate && (
                      <p className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                        <AlertTriangle className="w-3 h-3" />
                        Duplicate warning: {row.duplicateReason}
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={row.category}
                      onChange={(e) => onChangeCategory(row.id, e.target.value)}
                      className="rounded-lg border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-2.5 py-1 text-xs focus:outline-none focus:border-[#167D5A]"
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    {row.isDuplicate ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                        Potential Duplicate
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E4F4EB] text-[#167D5A]">
                        {Math.round((row.confidence || 0.94) * 100)}% Match
                      </span>
                    )}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-bold whitespace-nowrap ${
                      row.type === 'income' ? 'text-[#167D5A]' : 'text-[#172B25] dark:text-white'
                    }`}
                  >
                    {row.type === 'income' ? '+' : '-'}
                    {formatMoney(row.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
