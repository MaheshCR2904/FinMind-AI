import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowDownLeft, ArrowUpRight, Sparkles } from 'lucide-react';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../../utils/financialCalculations';
import { aiService } from '../../services/aiService';
import { USE_LIVE_BACKEND } from '../../services/apiClient';

export default function TransactionModal({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  defaultType = 'expense',
}) {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [form, setForm] = useState({
    title: '',
    amount: '',
    type: defaultType,
    category: defaultType === 'income' ? 'Salary' : 'Food',
    date: todayIso,
    paymentMethod: 'UPI',
    notes: '',
  });
  const [error, setError] = useState('');
  const [categoryEditedManually, setCategoryEditedManually] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState(null);

  useEffect(() => {
    if (initialData) {
      setForm({
        title: initialData.title || '',
        amount: String(initialData.amount || ''),
        type: initialData.type || 'expense',
        category: initialData.category || 'Food',
        date: initialData.date || todayIso,
        paymentMethod: initialData.paymentMethod || 'UPI',
        notes: initialData.notes || initialData.description || '',
      });
      setCategoryEditedManually(true);
    } else {
      setForm({
        title: '',
        amount: '',
        type: defaultType,
        category: defaultType === 'income' ? 'Salary' : 'Food',
        date: todayIso,
        paymentMethod: defaultType === 'income' ? 'NEFT Bank Transfer' : 'UPI',
        notes: '',
      });
      setCategoryEditedManually(false);
    }
    setAiSuggestion(null);
    setError('');
  }, [initialData, defaultType, isOpen, todayIso]);

  useEffect(() => {
    if (!isOpen || !USE_LIVE_BACKEND || initialData || categoryEditedManually) return;
    const text = form.title.trim();
    if (text.length < 3) {
      setAiSuggestion(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await aiService.categorizeExpense({
          description: text,
          type: form.type,
          amount: form.amount ? Number(form.amount) : undefined,
        });
        if (!cancelled && res?.suggested_category) {
          setAiSuggestion(res);
          setForm((prev) => ({ ...prev, category: res.suggested_category }));
        }
      } catch {
        // Silent fallback so manual selection always remains responsive
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [form.title, form.type, form.amount, isOpen, initialData, categoryEditedManually]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const numericAmount = Number(form.amount);
    if (!form.title.trim()) {
      setError('Please enter a transaction description.');
      return;
    }
    if (!numericAmount || numericAmount <= 0) {
      setError('Please enter a valid positive amount.');
      return;
    }
    if (!form.date) {
      setError('Please select a transaction date.');
      return;
    }
    onSubmit({
      ...form,
      title: form.title.trim(),
      amount: Math.round(numericAmount),
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#172B25]/40 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5EAE7] dark:border-slate-800">
              <div>
                <h3 className="font-display font-bold text-base text-[#172B25] dark:text-slate-100">
                  {initialData ? 'Edit Transaction' : 'New Transaction'}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Log verified income or expenditure to update your budget metrics.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-[#64748B] hover:bg-[#F7F9FC] dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              {/* Type Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F7F9FC] dark:bg-slate-800 border border-[#E5EAE7] dark:border-slate-700">
                <button
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      type: 'expense',
                      category: EXPENSE_CATEGORIES.includes(f.category) ? f.category : 'Food',
                    }))
                  }
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    form.type === 'expense'
                      ? 'bg-white dark:bg-slate-900 text-[#172B25] dark:text-slate-100 shadow-sm'
                      : 'text-[#64748B] dark:text-slate-400'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
                  Expense
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      type: 'income',
                      category: INCOME_CATEGORIES.includes(f.category) ? f.category : 'Salary',
                    }))
                  }
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    form.type === 'income'
                      ? 'bg-white dark:bg-slate-900 text-[#167D5A] dark:text-emerald-400 shadow-sm'
                      : 'text-[#64748B] dark:text-slate-400'
                  }`}
                >
                  <ArrowDownLeft className="w-3.5 h-3.5 text-[#167D5A]" />
                  Income
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
                    Title / Merchant
                  </label>
                  <input
                    type="text"
                    placeholder={form.type === 'income' ? 'e.g. Monthly Salary or Freelance' : 'e.g. Fresh Basket Groceries'}
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
                    Amount (INR ₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="1500"
                    value={form.amount}
                    onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                    className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
                    Date
                  </label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                    className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5 gap-2">
                    <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300">
                      Category
                    </label>
                    {aiSuggestion && (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300 text-[10px] font-semibold"
                        title={aiSuggestion.reason}
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        AI Suggested
                      </span>
                    )}
                  </div>
                  <select
                    value={form.category}
                    onChange={(e) => {
                      setCategoryEditedManually(true);
                      setForm((f) => ({ ...f, category: e.target.value }));
                    }}
                    className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
                  >
                    {(form.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
                    Payment Method
                  </label>
                  <select
                    value={form.paymentMethod}
                    onChange={(e) => setForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                    className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Debit Card">Debit Card</option>
                    <option value="Credit Card">Credit Card</option>
                    <option value="NEFT Bank Transfer">NEFT Bank Transfer</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Add context for future reports..."
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                    className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-[#E5EAE7] dark:border-slate-700 text-xs font-semibold text-[#64748B] hover:bg-[#F7F9FC] dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  {initialData ? 'Save Changes' : 'Add Transaction'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
