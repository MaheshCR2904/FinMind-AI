import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Search,
  Settings,
  Sparkles,
  User,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { USE_LIVE_BACKEND } from '../../services/apiClient';
import ThemeToggle from '../common/ThemeToggle';
import { NAV_ITEMS } from './Sidebar';

export default function Navbar({ onOpenMobile }) {
  const {
    user,
    logout,
    globalSearch,
    setGlobalSearch,
    setAssistantDrawerOpen,
    shoppingDeltaPct,
    aiAlerts,
    unreadAlertCount,
    markAiAlertRead,
  } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const currentNav =
    NAV_ITEMS.find((n) =>
      n.end ? location.pathname === n.path : location.pathname.startsWith(n.path)
    ) || NAV_ITEMS[0];

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (globalSearch.trim() && location.pathname !== '/dashboard/transactions') {
      navigate('/dashboard/transactions');
    }
  };

  const notifications = USE_LIVE_BACKEND
    ? aiAlerts.map((a) => ({
        id: a.id,
        title: a.title,
        desc: a.description,
        time: a.is_read ? 'Read' : a.severity === 'high' ? 'High' : 'New',
        isRead: a.is_read,
        isBackendAlert: true,
      }))
    : [
        {
          id: 'n1',
          title: 'Shopping Spend Alert',
          desc: `Shopping increased ${Math.abs(shoppingDeltaPct)}% vs last month.`,
          time: 'Just now',
          isRead: false,
        },
        {
          id: 'n2',
          title: 'Upcoming SIP Auto-Debit',
          desc: '₹5,000 scheduled for 18 Dec 2026.',
          time: '2h ago',
          isRead: false,
        },
        {
          id: 'n3',
          title: 'Document Ready',
          desc: 'HDFC_Statement_Nov2026.pdf parsed 5 transactions.',
          time: 'Yesterday',
          isRead: true,
        },
      ];

  const activeBadgeCount = USE_LIVE_BACKEND ? unreadAlertCount : notifications.length;

  return (
    <header className="no-print h-16 px-4 sm:px-6 border-b border-[#E5EAE7] dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm flex items-center justify-between gap-3 sticky top-0 z-30">
      {/* Left: Mobile menu + Breadcrumb / Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="lg:hidden h-9 w-9 rounded-xl border border-[#E5EAE7] dark:border-slate-700 flex items-center justify-center text-[#172B25] dark:text-slate-200 hover:bg-[#F7F9FC] dark:hover:bg-slate-800 cursor-pointer"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="min-w-0">
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-[#64748B] dark:text-slate-400">
            <span>FinMind AI</span>
            <span>/</span>
            <span className="text-[#167D5A] dark:text-emerald-400">{currentNav.label}</span>
          </div>
          <h1 className="font-display font-bold text-base sm:text-lg text-[#172B25] dark:text-slate-100 truncate">
            {currentNav.label}
          </h1>
        </div>
      </div>

      {/* Right: Search + AI Quick + Notifications + Theme + Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        <form onSubmit={handleSearchSubmit} className="relative hidden md:block w-56 lg:w-64">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Search transactions..."
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 text-xs text-[#172B25] dark:text-slate-100 placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
          />
        </form>

        <button
          type="button"
          onClick={() => setAssistantDrawerOpen(true)}
          className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300 border border-[#167D5A]/20 text-xs font-semibold hover:bg-[#d5efe0] dark:hover:bg-emerald-900/70 transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Ask AI
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((o) => !o);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="relative h-9 w-9 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center text-[#64748B] hover:text-[#172B25] dark:hover:text-slate-100 hover:bg-[#F7F9FC] dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {activeBadgeCount > 0 && (
              <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#167D5A]" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-3 z-40">
              <div className="flex items-center justify-between px-2 pb-2 border-b border-[#E5EAE7] dark:border-slate-800">
                <span className="text-xs font-semibold text-[#172B25] dark:text-slate-100">
                  Smart Alerts
                </span>
                <span className="text-[11px] font-medium text-[#167D5A]">
                  {activeBadgeCount} unread
                </span>
              </div>
              <div className="divide-y divide-[#E5EAE7]/70 dark:divide-slate-800 mt-1 max-h-72 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="p-3 text-xs text-[#64748B]">
                    No financial alerts yet. Alerts appear automatically when budgets, spending spikes, or goal milestones trigger.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (n.isBackendAlert && !n.isRead) {
                          markAiAlertRead(n.id);
                        }
                      }}
                      className={`w-full text-left p-2.5 hover:bg-[#F7F9FC] dark:hover:bg-slate-800/60 rounded-xl transition-colors cursor-pointer ${
                        n.isRead ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#172B25] dark:text-slate-100">{n.title}</p>
                        <span className="text-[10px] font-medium text-[#167D5A]">{n.time}</span>
                      </div>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">{n.desc}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <ThemeToggle />

        {/* Profile Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((o) => !o);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-[#F7F9FC] dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <div className="h-7 w-7 rounded-lg bg-[#167D5A] text-white text-xs font-bold flex items-center justify-center">
              {user.avatarInitials}
            </div>
            <span className="hidden sm:inline text-xs font-semibold text-[#172B25] dark:text-slate-100">
              {user.name}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[#64748B]" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#E5EAE7] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-2 z-40">
              <div className="px-3 py-2 border-b border-[#E5EAE7] dark:border-slate-800">
                <p className="text-xs font-semibold text-[#172B25] dark:text-slate-100">{user.fullName}</p>
                <p className="text-[11px] text-[#64748B] truncate">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/dashboard/settings');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 mt-1 rounded-xl text-xs font-medium text-[#172B25] dark:text-slate-200 hover:bg-[#F7F9FC] dark:hover:bg-slate-800 cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-[#64748B]" />
                Profile & Preferences
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/dashboard/settings');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#172B25] dark:text-slate-200 hover:bg-[#F7F9FC] dark:hover:bg-slate-800 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-[#64748B]" />
                Workspace Settings
              </button>
              <button
                type="button"
                onClick={async () => {
                  setProfileOpen(false);
                  await logout();
                  navigate('/login');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
