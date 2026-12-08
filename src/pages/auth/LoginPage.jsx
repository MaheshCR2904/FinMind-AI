import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight, Sparkles } from 'lucide-react';
import BrandLogo from '../../components/common/BrandLogo';
import ThemeToggle from '../../components/common/ThemeToggle';
import { useApp } from '../../context/AppContext';
import { USE_LIVE_BACKEND } from '../../services/apiClient';

export default function LoginPage() {
  const { login, loginDemo } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [email, setEmail] = useState(
    location.state?.email || (USE_LIVE_BACKEND ? '' : 'mahesh@finmind.ai')
  );
  const [password, setPassword] = useState(USE_LIVE_BACKEND ? '' : 'FinMind@2026');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(location.state?.registeredMessage || '');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password || password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    try {
      setLoading(true);
      await login({ email: email.trim(), password, rememberMe });
      setSuccess('Signed in successfully! Redirecting to your workspace...');
      setTimeout(() => navigate(redirectTo, { replace: true }), 350);
    } catch (err) {
      setError(err.message || 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setLoading(true);
    await loginDemo();
    navigate(redirectTo, { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] dark:bg-[#0B1210] flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between">
        <Link to="/">
          <BrandLogo />
        </Link>
        <ThemeToggle />
      </div>

      <div className="max-w-md w-full mx-auto my-8 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-6 sm:p-8 shadow-[0_8px_30px_rgba(23,43,37,0.05)]">
        <div className="mb-6">
          <h1 className="font-display font-bold text-2xl text-[#172B25] dark:text-white">
            Welcome back
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1">
            Sign in to access your FinMind AI dashboard and Digital Twin.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 border border-[#167D5A]/30 px-3.5 py-2.5 text-xs text-[#167D5A] dark:text-emerald-300">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="mahesh@finmind.ai"
              className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[#167D5A] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 pr-10 text-sm text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172B25] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-[#E5EAE7] text-[#167D5A] focus:ring-[#167D5A]"
            />
            Remember me on this device
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-[#167D5A] hover:bg-[#126649] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {loading ? 'Signing in...' : 'Sign In'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-[#E5EAE7] dark:border-slate-800 space-y-3">
          {!USE_LIVE_BACKEND && (
            <button
              type="button"
              onClick={handleDemo}
              className="w-full py-2.5 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 hover:bg-[#d6eee0] text-[#167D5A] dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Instant 1-Click Demo Login (Mahesh)
            </button>
          )}

          <p className="text-center text-xs text-[#64748B]">
            New to FinMind AI?{' '}
            <Link to="/register" className="font-semibold text-[#167D5A] hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>

      <p className="text-center text-xs text-[#64748B]">
        FinMind AI · Your Money. Your Decisions. Your AI.
      </p>
    </div>
  );
}
