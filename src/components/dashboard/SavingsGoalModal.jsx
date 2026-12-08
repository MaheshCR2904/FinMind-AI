import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Target, X } from 'lucide-react';

export default function SavingsGoalModal({ isOpen, onClose, onSubmit, initialData = null }) {
  const [form, setForm] = useState({
    name: '',
    description: '',
    target_amount: '',
    saved_amount: '0',
    deadline: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialData) {
      setForm({
        name: initialData.name || '',
        description: initialData.description || '',
        target_amount: String(initialData.target_amount ?? ''),
        saved_amount: String(initialData.saved_amount ?? 0),
        deadline: initialData.deadline || '',
      });
    } else {
      setForm({
        name: '',
        description: '',
        target_amount: '',
        saved_amount: '0',
        deadline: '',
      });
    }
    setError('');
  }, [initialData, isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const target = Number(form.target_amount);
    const saved = Number(form.saved_amount || 0);

    if (!form.name.trim()) {
      setError('Please enter a goal name.');
      return;
    }
    if (!target || target <= 0) {
      setError('Target amount must be greater than 0.');
      return;
    }
    if (saved < 0 || saved > target) {
      setError('Saved amount must be between 0 and target amount.');
      return;
    }

    try {
      setSaving(true);
      await onSubmit({
        name: form.name.trim(),
        description: form.description.trim(),
        target_amount: target,
        saved_amount: saved,
        deadline: form.deadline,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save savings goal.');
    } finally {
      setSaving(false);
    }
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
            className="relative z-10 w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5EAE7] dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-[#167D5A]" />
                <h3 className="font-display font-bold text-base text-[#172B25] dark:text-slate-100">
                  {initialData ? 'Edit Savings Goal' : 'New Savings Goal'}
                </h3>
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

              <div>
                <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
                  Goal Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. New Laptop or Emergency Reserve"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#167D5A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
                    Target Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="75000"
                    value={form.target_amount}
                    onChange={(e) => setForm((f) => ({ ...f, target_amount: e.target.value }))}
                    className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#167D5A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
                    Saved So Far (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="15000"
                    value={form.saved_amount}
                    onChange={(e) => setForm((f) => ({ ...f, saved_amount: e.target.value }))}
                    className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#167D5A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
                  Target Deadline (Optional)
                </label>
                <input
                  type="date"
                  value={form.deadline}
                  onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
                  className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#167D5A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Why this goal matters..."
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#167D5A]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-[#E5EAE7] dark:border-slate-700 text-xs font-semibold text-[#64748B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#167D5A] hover:bg-[#126649] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : initialData ? 'Save Changes' : 'Create Goal'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
