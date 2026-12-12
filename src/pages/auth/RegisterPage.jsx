import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight, MailCheck, RefreshCw } from 'lucide-react';
import BrandLogo from '../../components/common/BrandLogo';
import ThemeToggle from '../../components/common/ThemeToggle';
import { useApp } from '../../context/AppContext';
import { USE_LIVE_BACKEND } from '../../services/apiClient';

export default function RegisterPage() {
  const { register, verifyEmail, resendVerification } = useApp();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const normalizedEmail = email.trim().toLowerCase();
    setEmail(normalizedEmail);

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
      setError('Please enter a valid lowercase email address (e.g. name@gmail.com).');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must include uppercase, lowercase, and at least one number.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      setLoading(true);
      const res = await register({ fullName, email: normalizedEmail, password });
      if (USE_LIVE_BACKEND && res?.verification_required) {
        setOtpStep(true);
        setSuccess(`We sent a 6-digit confirmation code to ${normalizedEmail}. Enter it below to activate your account.`);
      } else if (USE_LIVE_BACKEND) {
        setSuccess('Account created successfully! Redirecting to sign in...');
        setTimeout(() => {
          navigate('/login', {
            state: {
              email: normalizedEmail,
              registeredMessage: 'Account created successfully! Please sign in.',
            },
          });
        }, 450);
      } else {
        setSuccess('Account created! Preparing your FinMind AI workspace...');
        setTimeout(() => navigate('/dashboard'), 500);
      }
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const cleanCode = otpCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setError('Please enter the 6-digit numeric confirmation code from your email.');
      return;
    }
    try {
      setLoading(true);
      await verifyEmail({ email: email.trim().toLowerCase(), code: cleanCode, rememberMe: true });
      setSuccess('Email confirmed! Redirecting to your workspace...');
      setTimeout(() => navigate('/dashboard', { replace: true }), 400);
    } catch (err) {
      setError(err.message || 'Invalid or expired confirmation code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    setError('');
    try {
      setResending(true);
      const res = await resendVerification(email.trim().toLowerCase());
      setSuccess(res.message || 'A fresh confirmation code has been sent to your email.');
    } catch (err) {
      setError(err.message || 'Could not resend confirmation code.');
    } finally {
      setResending(false);
    }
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
            Create your FinMind account
          </h1>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1">
            Start planning smarter budgets and financial simulations in minutes.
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

        {otpStep ? (
          <form onSubmit={handleVerifyCode} noValidate className="space-y-4">
            <div className="rounded-xl bg-[#F7F9FC] dark:bg-slate-800 border border-[#E5EAE7] dark:border-slate-700 p-3.5 flex items-center gap-3">
              <MailCheck className="w-5 h-5 text-[#167D5A] shrink-0" />
              <div className="text-xs text-[#64748B] dark:text-slate-300">
                Confirming <span className="font-semibold text-[#172B25] dark:text-white">{email}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
                6-Digit Confirmation Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full text-center tracking-[0.4em] font-mono text-lg rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-[#167D5A] hover:bg-[#126649] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {loading ? 'Confirming...' : 'Verify & Open Dashboard'}
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={handleResendCode}
                disabled={resending}
                className="inline-flex items-center gap-1 font-semibold text-[#167D5A] hover:underline cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                {resending ? 'Resending...' : 'Resend Code'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOtpStep(false);
                  setOtpCode('');
                  setError('');
                }}
                className="text-[#64748B] hover:text-[#172B25] dark:hover:text-white cursor-pointer"
              >
                Use different email
              </button>
            </div>
          </form>
        ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Mahesh Sharma"
              className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value.toLowerCase())}
              placeholder="you@gmail.com"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
            />
            <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
              Automatically formatted in lowercase. Use your real email address.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars (A-Z, a-z, 0-9)"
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

          <div>
            <label className="block text-xs font-medium text-[#172B25] dark:text-slate-300 mb-1.5">
              Confirm Password
            </label>
            <input
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="w-full rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC]/60 dark:bg-slate-800 px-3.5 py-2.5 text-sm text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-[#167D5A] hover:bg-[#126649] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {loading ? 'Creating account...' : 'Create Account'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
        )}

        <p className="mt-5 text-center text-xs text-[#64748B]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#167D5A] hover:underline">
            Sign in
          </Link>
        </p>
      </div>

      <p className="text-center text-xs text-[#64748B]">
        FinMind AI · Your Money. Your Decisions. Your AI.
      </p>
    </div>
  );
}
