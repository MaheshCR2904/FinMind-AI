import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export default function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useApp();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
      title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
      className={`inline-flex items-center justify-center h-9 w-9 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#172B25] dark:text-slate-200 hover:bg-[#F7F9FC] dark:hover:bg-slate-700 transition-colors cursor-pointer ${className}`}
    >
      {theme === 'light' ? <Moon className="w-4 h-4 text-[#64748B]" /> : <Sun className="w-4 h-4 text-amber-400" />}
    </button>
  );
}
