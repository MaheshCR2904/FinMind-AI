import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Filter,
  Plus,
  Search,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../../utils/financialCalculations';
import { exportTransactionsToCsv } from '../../utils/formatters';
import TransactionTable from '../../components/transactions/TransactionTable';
import TransactionModal from '../../components/transactions/TransactionModal';
import LoadingSkeleton from '../../components/common/LoadingSkeleton';

export default function TransactionsPage() {
  const {
    transactions,
    loadingTransactions,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    formatMoney,
    globalSearch,
    setGlobalSearch,
  } = useApp();

  const [typeFilter, setTypeFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('date_desc');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState('expense');
  const [editingTx, setEditingTx] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const allFilterCategories = useMemo(
    () => Array.from(new Set([...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES])),
    []
  );

  const filtered = useMemo(() => {
    return transactions
      .filter((tx) => {
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (sourceFilter !== 'all' && (tx.source || 'manual') !== sourceFilter) return false;
        if (categoryFilter !== 'All' && tx.category !== categoryFilter) return false;
        if (dateFrom && tx.date < dateFrom) return false;
        if (dateTo && tx.date > dateTo) return false;
        if (globalSearch.trim()) {
          const q = globalSearch.toLowerCase();
          const match =
            tx.title.toLowerCase().includes(q) ||
            tx.category.toLowerCase().includes(q) ||
            (tx.notes || tx.description || '').toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'date_asc') return a.date > b.date ? 1 : -1;
        if (sortBy === 'amount_desc') return Number(b.amount) - Number(a.amount);
        if (sortBy === 'amount_asc') return Number(a.amount) - Number(b.amount);
        return a.date < b.date ? 1 : -1;
      });
  }, [transactions, typeFilter, sourceFilter, categoryFilter, dateFrom, dateTo, globalSearch, sortBy]);

  const totals = useMemo(() => {
    const inflow = filtered.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const outflow = filtered.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    return { inflow, outflow, net: inflow - outflow };
  }, [filtered]);

  const handleOpenAdd = (type) => {
    setEditingTx(null);
    setModalType(type);
    setModalOpen(true);
  };

  const handleEdit = (tx) => {
    setEditingTx(tx);
    setModalType(tx.type);
    setModalOpen(true);
  };

  const notify = (msg) => {
    setErrorMsg('');
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 2600);
  };

  const handleDelete = async (id) => {
    try {
      await deleteTransaction(id);
      notify('Transaction deleted.');
    } catch (err) {
      setErrorMsg(err.message || 'Unable to delete transaction.');
    }
  };

  const handleSubmit = async (form) => {
    try {
      if (editingTx) {
        await updateTransaction(editingTx.id, form);
        notify('Transaction updated.');
      } else {
        await addTransaction(form);
        notify('Transaction saved.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Unable to save transaction.');
    }
  };

  const resetFilters = () => {
    setTypeFilter('all');
    setSourceFilter('all');
    setCategoryFilter('All');
    setDateFrom('');
    setDateTo('');
    setSortBy('date_desc');
    setGlobalSearch('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
            Transaction Ledger
          </h2>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            Add, edit, filter, and export verified income and expense records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportTransactionsToCsv(filtered)}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 text-xs font-semibold text-[#172B25] dark:text-slate-100 hover:border-[#167D5A] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => handleOpenAdd('income')}
            className="px-3.5 py-2 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300 border border-[#167D5A]/20 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            Add Income
          </button>
          <button
            type="button"
            onClick={() => handleOpenAdd('expense')}
            className="px-4 py-2 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Expense
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 border border-[#167D5A]/30 px-4 py-2.5 text-xs font-semibold text-[#167D5A] dark:text-emerald-300">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#64748B]">Filtered Income</p>
            <p className="font-display font-bold text-lg text-[#167D5A] dark:text-emerald-400 mt-0.5">
              {formatMoney(totals.inflow)}
            </p>
          </div>
          <div className="h-9 w-9 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] flex items-center justify-center">
            <ArrowDownLeft className="w-4 h-4" />
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#64748B]">Filtered Expenses</p>
            <p className="font-display font-bold text-lg text-[#172B25] dark:text-white mt-0.5">
              {formatMoney(totals.outflow)}
            </p>
          </div>
          <div className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#172B25] dark:text-slate-200 flex items-center justify-center">
            <ArrowUpRight className="w-4 h-4" />
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#64748B]">Net Balance ({filtered.length} entries)</p>
            <p className="font-display font-bold text-lg text-[#172B25] dark:text-white mt-0.5">
              {formatMoney(totals.net)}
            </p>
          </div>
          <div className="h-9 w-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center">
            <Wallet className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#172B25] dark:text-slate-200">
            <Filter className="w-3.5 h-3.5 text-[#167D5A]" />
            Search & Filters
          </span>
          {(typeFilter !== 'all' || categoryFilter !== 'All' || dateFrom || dateTo || globalSearch) && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-[#167D5A] hover:underline cursor-pointer"
            >
              Reset all
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search title or notes..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs focus:outline-none focus:border-[#167D5A]"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs focus:outline-none focus:border-[#167D5A]"
          >
            <option value="all">All Types</option>
            <option value="expense">Expenses Only</option>
            <option value="income">Income Only</option>
            <option value="transfer">Transfers Only</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            aria-label="Filter by source"
            className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs focus:outline-none focus:border-[#167D5A]"
          >
            <option value="all">All Sources</option>
            <option value="manual">Manual Entry</option>
            <option value="account_aggregator">Account Aggregator</option>
            <option value="statement_import">Statement Import</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs focus:outline-none focus:border-[#167D5A]"
          >
            <option value="All">All Categories</option>
            {allFilterCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs focus:outline-none focus:border-[#167D5A]"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To date"
            className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs focus:outline-none focus:border-[#167D5A]"
          />

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort transactions"
            className="h-9 px-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs focus:outline-none focus:border-[#167D5A]"
          >
            <option value="date_desc">Sort: Newest Date</option>
            <option value="date_asc">Sort: Oldest Date</option>
            <option value="amount_desc">Sort: Highest Amount</option>
            <option value="amount_asc">Sort: Lowest Amount</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 shadow-[0_2px_12px_rgba(23,43,37,0.03)] overflow-hidden">
        {loadingTransactions ? (
          <div className="p-6">
            <LoadingSkeleton rows={5} />
          </div>
        ) : (
          <TransactionTable
            transactions={filtered}
            onEdit={handleEdit}
            onDelete={handleDelete}
            onAddFirst={() => handleOpenAdd('expense')}
          />
        )}
      </div>

      <TransactionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        initialData={editingTx}
        defaultType={modalType}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
