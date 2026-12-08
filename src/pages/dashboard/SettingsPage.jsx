import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, KeyRound, LogOut, Shield, Sparkles, User } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CURRENCY_CONFIG } from '../../utils/formatters';

export default function SettingsPage() {
  const {
    user,
    updateUserProfile,
    financialProfile,
    updateFinancialProfile,
    settings,
    updateSettings,
    savingsGoal,
    updateSavingsGoal,
    theme,
    setTheme,
    logout,
    changePassword,
  } = useApp();
  const navigate = useNavigate();

  const [profileForm, setProfileForm] = useState({
    fullName: user.fullName || 'Mahesh Sharma',
    name: user.name || 'Mahesh',
    email: user.email || 'mahesh@finmind.ai',
    role: user.role || 'Product Analyst · Bengaluru',
    phone: user.phone || '+91 98765 43210',
  });

  const [finProfileForm, setFinProfileForm] = useState({
    monthly_income: financialProfile?.monthly_income ?? 0,
    monthly_budget: financialProfile?.monthly_budget ?? 0,
  });

  React.useEffect(() => {
    setFinProfileForm({
      monthly_income: financialProfile?.monthly_income ?? 0,
      monthly_budget: financialProfile?.monthly_budget ?? 0,
    });
  }, [financialProfile?.monthly_income, financialProfile?.monthly_budget]);

  const [passwordForm, setPasswordForm] = useState({
    current: '',
    next: '',
    confirm: '',
  });
  const [statusMsg, setStatusMsg] = useState('');
  const [pwError, setPwError] = useState('');

  const notifySaved = (msg = 'Settings saved successfully.') => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 2500);
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    updateUserProfile({
      ...profileForm,
      avatarInitials: profileForm.fullName
        .trim()
        .split(' ')
        .map((p) => p[0]?.toUpperCase())
        .slice(0, 2)
        .join(''),
    });
    notifySaved('Personal profile updated.');
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwError('');
    if (!passwordForm.current || passwordForm.next.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (
      !/[A-Z]/.test(passwordForm.next) ||
      !/[a-z]/.test(passwordForm.next) ||
      !/\d/.test(passwordForm.next)
    ) {
      setPwError('New password must include uppercase, lowercase, and at least one number.');
      return;
    }
    if (passwordForm.next !== passwordForm.confirm) {
      setPwError('New password confirmation does not match.');
      return;
    }
    try {
      await changePassword({
        currentPassword: passwordForm.current,
        newPassword: passwordForm.next,
      });
      setPasswordForm({ current: '', next: '', confirm: '' });
      notifySaved('Password updated.');
    } catch (err) {
      setPwError(err.message || 'Unable to update password.');
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
            Settings & Preferences
          </h2>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
            Manage your profile, currency, theme, AI assistant behavior, and security controls.
          </p>
        </div>

        {statusMsg && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E4F4EB] text-[#167D5A] text-xs font-semibold">
            <Check className="w-3.5 h-3.5" />
            {statusMsg}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Personal Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[#167D5A]" />
            <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
              Personal Profile
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Full Name</label>
              <input
                type="text"
                value={profileForm.fullName}
                onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-[#167D5A]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Greeting Name</label>
              <input
                type="text"
                value={profileForm.name}
                onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-[#167D5A]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Email</label>
              <input
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-[#167D5A]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Phone</label>
              <input
                type="text"
                value={profileForm.phone}
                onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-[#167D5A]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#64748B] mb-1">Role & Location</label>
              <input
                type="text"
                value={profileForm.role}
                onChange={(e) => setProfileForm((p) => ({ ...p, role: e.target.value }))}
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-[#167D5A]"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold cursor-pointer"
          >
            Save Profile
          </button>
        </form>

        {/* Financial, Language & Theme Preferences */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-4">
          <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
            Financial, Language & Theme Preferences
          </h3>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Display Currency (Default: INR ₹)
              </label>
              <select
                value={settings.currency}
                onChange={(e) => {
                  updateSettings({ currency: e.target.value });
                  notifySaved(`Display currency switched to ${e.target.value}.`);
                }}
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-[#167D5A]"
              >
                {Object.entries(CURRENCY_CONFIG).map(([code, cfg]) => (
                  <option key={code} value={code}>
                    {cfg.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Language</label>
              <select
                value={settings.language}
                onChange={(e) => {
                  updateSettings({ language: e.target.value });
                  notifySaved('Language preference updated.');
                }}
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-[#167D5A]"
              >
                <option>English (India)</option>
                <option>English (US)</option>
                <option>Hindi (हिन्दी)</option>
                <option>Kannada (ಕನ್ನಡ)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Monthly Income &amp; Monthly Budget (MongoDB Financial Profile)
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  min="0"
                  step="500"
                  aria-label="Monthly Income"
                  placeholder="Monthly Income"
                  value={finProfileForm.monthly_income}
                  onChange={(e) =>
                    setFinProfileForm((p) => ({ ...p, monthly_income: Number(e.target.value) || 0 }))
                  }
                  className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm font-semibold focus:outline-none focus:border-[#167D5A]"
                />
                <input
                  type="number"
                  min="0"
                  step="500"
                  aria-label="Monthly Budget"
                  placeholder="Monthly Budget"
                  value={finProfileForm.monthly_budget}
                  onChange={(e) =>
                    setFinProfileForm((p) => ({ ...p, monthly_budget: Number(e.target.value) || 0 }))
                  }
                  className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm font-semibold focus:outline-none focus:border-[#167D5A]"
                />
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await updateFinancialProfile({
                      monthly_income: finProfileForm.monthly_income,
                      monthly_budget: finProfileForm.monthly_budget,
                      currency: settings.currency,
                    });
                    notifySaved('Financial profile saved to MongoDB.');
                  } catch (err) {
                    setPwError(err.message || 'Could not save financial profile.');
                  }
                }}
                className="mt-2 px-3.5 py-1.5 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300 text-xs font-semibold cursor-pointer"
              >
                Save Financial Profile
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                Monthly Savings Goal Target (INR ₹)
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={savingsGoal.monthlyTarget}
                onChange={(e) => {
                  updateSavingsGoal({ ...savingsGoal, monthlyTarget: Number(e.target.value) || 0 });
                  notifySaved('Savings target updated.');
                }}
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm font-semibold focus:outline-none focus:border-[#167D5A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1.5">Theme Mode</label>
              <div className="grid grid-cols-2 gap-2">
                {['light', 'dark'].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setTheme(mode);
                      notifySaved(`Switched to ${mode} theme.`);
                    }}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold capitalize cursor-pointer transition-colors ${
                      theme === mode
                        ? 'bg-[#E4F4EB] dark:bg-emerald-950/60 border-[#167D5A] text-[#167D5A] dark:text-emerald-300'
                        : 'bg-[#F7F9FC] dark:bg-slate-800 border-[#E5EAE7] dark:border-slate-700 text-[#64748B]'
                    }`}
                  >
                    {mode} Theme
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* AI Assistant & Privacy Settings */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#167D5A]" />
            <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
              AI Assistant & Privacy
            </h3>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-[#64748B] mb-1">AI Response Style</label>
              <select
                value={settings.aiTone}
                onChange={(e) => {
                  updateSettings({ aiTone: e.target.value });
                  notifySaved('AI tone updated.');
                }}
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-[#167D5A]"
              >
                <option>Analytical & Concise</option>
                <option>Coaching & Encouraging</option>
                <option>Detailed Financial Breakdown</option>
              </select>
            </div>

            {[
              {
                key: 'notifications',
                title: 'Application & Budget Notifications',
                desc: 'Enable email and dashboard alert notifications.',
              },
              {
                key: 'aiProactiveInsights',
                title: 'Proactive AI Spending Alerts',
                desc: 'Highlight category spikes (+15% MoM) on Overview.',
              },
              {
                key: 'aiVoiceEnabled',
                title: 'Text-to-Speech Voice Playback',
                desc: 'Allow speaking AI answers aloud in the assistant.',
              },
              {
                key: 'twoFactorEnabled',
                title: 'Two-Factor Authentication (2FA)',
                desc: 'Require secondary verification for exports.',
              },
              {
                key: 'dataSharingAnalytics',
                title: 'Anonymized Model Improvement',
                desc: 'Keep disabled for strict local-only ledger privacy.',
              },
            ].map((toggle) => (
              <label
                key={toggle.key}
                className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[#F7F9FC] dark:bg-slate-800/50 border border-[#E5EAE7]/70 dark:border-slate-800 cursor-pointer"
              >
                <div>
                  <p className="font-semibold text-[#172B25] dark:text-slate-100">{toggle.title}</p>
                  <p className="text-[11px] text-[#64748B]">{toggle.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(settings[toggle.key])}
                  onChange={(e) => {
                    updateSettings({ [toggle.key]: e.target.checked });
                    notifySaved('Preference updated.');
                  }}
                  className="h-4 w-4 accent-[#167D5A] cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Security & Password Change */}
        <form
          onSubmit={handlePasswordChange}
          className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#167D5A]" />
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white">
                Security & Session
              </h3>
            </div>

            {pwError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                {pwError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  value={passwordForm.current}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, current: e.target.value }))}
                  className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-[#167D5A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">New Password</label>
                <input
                  type="password"
                  value={passwordForm.next}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, next: e.target.value }))}
                  className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-[#167D5A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#64748B] mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={passwordForm.confirm}
                  onChange={(e) => setPasswordForm((p) => ({ ...p, confirm: e.target.value }))}
                  className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-[#167D5A]"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5EAE7] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              Update Password
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
