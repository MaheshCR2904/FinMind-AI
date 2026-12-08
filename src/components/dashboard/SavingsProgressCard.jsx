import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Edit2,
  Plus,
  PlusCircle,
  Target,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatShortDate } from '../../utils/formatters';
import SavingsGoalModal from './SavingsGoalModal';

export default function SavingsProgressCard({ onAdjust }) {
  const {
    savingsGoal,
    savingsGoalsList,
    savingsGoalsSummary,
    createSavingsGoalItem,
    updateSavingsGoalItem,
    deleteSavingsGoalItem,
    formatMoney,
  } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [addingGoalId, setAddingGoalId] = useState(null);
  const [addAmount, setAddAmount] = useState('');
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const hasGoals = savingsGoalsList && savingsGoalsList.length > 0;
  const totalTarget = hasGoals
    ? savingsGoalsSummary.total_target || 0
    : savingsGoal.monthlyTarget || 0;
  const totalSaved = hasGoals
    ? savingsGoalsSummary.total_saved || 0
    : savingsGoal.monthlyAllocated || 0;
  const pct = totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;

  const showSuccess = (msg) => {
    setErrorMsg('');
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 2500);
  };

  const handleSaveModal = async (payload) => {
    if (editingGoal) {
      await updateSavingsGoalItem(editingGoal.id, payload);
      showSuccess('Savings goal updated.');
    } else {
      await createSavingsGoalItem(payload);
      showSuccess('Savings goal created.');
    }
  };

  const handleAddFunds = async (e, goal) => {
    e.preventDefault();
    setErrorMsg('');
    const amt = Number(addAmount);
    if (!amt || amt <= 0) {
      setErrorMsg('Enter a positive amount to add.');
      return;
    }
    try {
      await updateSavingsGoalItem(goal.id, { add_amount: amt });
      setAddingGoalId(null);
      setAddAmount('');
      showSuccess(`Added ${formatMoney(amt)} to ${goal.name}.`);
    } catch (err) {
      setErrorMsg(err.message || 'Could not add funds.');
    }
  };

  const handleDelete = async (goal) => {
    try {
      await deleteSavingsGoalItem(goal.id);
      showSuccess(`Deleted "${goal.name}".`);
    } catch (err) {
      setErrorMsg(err.message || 'Could not delete goal.');
    }
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 shadow-[0_2px_12px_rgba(23,43,37,0.03)] flex flex-col justify-between space-y-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/70 text-[#167D5A] dark:text-emerald-400 flex items-center justify-center">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#172B25] dark:text-slate-100">
                Savings Progress
              </h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {hasGoals
                  ? `${savingsGoalsSummary.active_count || 0} active · ${savingsGoalsSummary.completed_count || 0} completed`
                  : savingsGoal.goalName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300">
              {pct}%
            </span>
            <button
              type="button"
              onClick={() => {
                setEditingGoal(null);
                setModalOpen(true);
              }}
              className="h-7 px-2.5 rounded-lg bg-[#167D5A] hover:bg-[#126649] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              New Goal
            </button>
          </div>
        </div>

        {feedback && (
          <div className="mt-3 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 px-3 py-2 text-[11px] font-semibold text-[#167D5A] dark:text-emerald-300">
            {feedback}
          </div>
        )}
        {errorMsg && (
          <div className="mt-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Overall Goal Summary Bar */}
        <div className="mt-4 space-y-1.5">
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-[#64748B] dark:text-slate-400">Total Saved Across Goals</span>
            <span className="font-semibold text-[#172B25] dark:text-slate-100">
              {formatMoney(totalSaved)}{' '}
              <span className="font-normal text-[#64748B]">/ {formatMoney(totalTarget)}</span>
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#F7F9FC] dark:bg-slate-800 overflow-hidden border border-[#E5EAE7] dark:border-slate-700">
            <div
              className="h-full rounded-full bg-[#167D5A] transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Individual MongoDB Savings Goals List */}
        {hasGoals ? (
          <div className="mt-4 space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {savingsGoalsList.map((goal) => {
              const completed = goal.status === 'completed';
              return (
                <div
                  key={goal.id}
                  className="rounded-xl border border-[#E5EAE7] dark:border-slate-800 bg-[#F7F9FC]/70 dark:bg-slate-800/40 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-xs font-semibold text-[#172B25] dark:text-slate-100 truncate">
                          {goal.name}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            completed
                              ? 'bg-[#E4F4EB] text-[#167D5A]'
                              : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {completed && <CheckCircle2 className="w-2.5 h-2.5" />}
                          {completed ? 'Completed' : 'Active'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {formatMoney(goal.saved_amount)} / {formatMoney(goal.target_amount)} · Remaining:{' '}
                        <strong>{formatMoney(goal.remaining_amount)}</strong>
                        {goal.deadline ? ` · Due ${formatShortDate(goal.deadline)}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!completed && (
                        <button
                          type="button"
                          onClick={() => {
                            setAddingGoalId(addingGoalId === goal.id ? null : goal.id);
                            setAddAmount('');
                          }}
                          title="Add money to goal"
                          className="p-1 rounded-lg text-[#167D5A] hover:bg-[#E4F4EB] cursor-pointer"
                        >
                          <PlusCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGoal(goal);
                          setModalOpen(true);
                        }}
                        title="Edit goal"
                        className="p-1 rounded-lg text-[#64748B] hover:text-[#167D5A] cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(goal)}
                        title="Delete goal"
                        className="p-1 rounded-lg text-[#64748B] hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="h-1.5 rounded-full bg-white dark:bg-slate-900 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#167D5A] transition-all duration-300"
                      style={{ width: `${Math.min(100, goal.progress_pct || 0)}%` }}
                    />
                  </div>

                  {addingGoalId === goal.id && (
                    <form onSubmit={(e) => handleAddFunds(e, goal)} className="flex items-center gap-2 pt-1">
                      <input
                        type="number"
                        min="1"
                        placeholder="Add ₹ amount"
                        value={addAmount}
                        onChange={(e) => setAddAmount(e.target.value)}
                        className="flex-1 h-8 px-2.5 rounded-lg border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:border-[#167D5A]"
                      />
                      <button
                        type="submit"
                        className="h-8 px-3 rounded-lg bg-[#167D5A] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Add
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-3 text-[11px] text-[#64748B] dark:text-slate-400">
            No savings goals yet. Click <strong>New Goal</strong> to create your first target.
          </p>
        )}
      </div>

      {onAdjust && (
        <button
          type="button"
          onClick={onAdjust}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#167D5A] dark:text-emerald-400 hover:underline cursor-pointer"
        >
          Optimize in AI Budget Studio
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}

      <SavingsGoalModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        initialData={editingGoal}
        onSubmit={handleSaveModal}
      />
    </div>
  );
}
