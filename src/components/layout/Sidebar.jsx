import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  ArrowLeftRight,
  Sliders,
  Cpu,
  FlaskConical,
  MessageSquareText,
  TrendingUp,
  FileText,
  BarChart3,
  PieChart,
  Activity,
  GitCompareArrows,
  Link2,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import BrandLogo from '../common/BrandLogo';

export const NAV_ITEMS = [
  { label: 'Overview', path: '/dashboard', icon: LayoutDashboard, end: true },
  { label: 'FinMind Connect', path: '/dashboard/connected-accounts', icon: Link2 },
  { label: 'Transactions', path: '/dashboard/transactions', icon: ArrowLeftRight },
  { label: 'Advanced Analytics', path: '/dashboard/analytics', icon: PieChart },
  { label: 'Spending & Recurring', path: '/dashboard/patterns', icon: Activity },
  { label: 'Comparisons', path: '/dashboard/comparisons', icon: GitCompareArrows },
  { label: 'AI Budget Studio', path: '/dashboard/budget', icon: Sliders },
  { label: 'Financial Digital Twin', path: '/dashboard/digital-twin', icon: Cpu },
  { label: 'What-If Simulator', path: '/dashboard/simulator', icon: FlaskConical },
  { label: 'AI Assistant', path: '/dashboard/assistant', icon: MessageSquareText },
  { label: 'Expense Forecast', path: '/dashboard/forecast', icon: TrendingUp },
  { label: 'Document Intelligence', path: '/dashboard/documents', icon: FileText },
  { label: 'Financial Reports', path: '/dashboard/reports', icon: BarChart3 },
  { label: 'Settings', path: '/dashboard/settings', icon: Settings },
];

export default function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) {
  const NavContent = ({ isMobile = false }) => (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#E5EAE7] dark:border-slate-800 shrink-0">
        <Link to="/" onClick={isMobile ? onCloseMobile : undefined} className="focus:outline-none">
          <BrandLogo collapsed={!isMobile && collapsed} />
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-[#64748B] hover:bg-[#F7F9FC] dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="h-7 w-7 rounded-lg border border-[#E5EAE7] dark:border-slate-700 flex items-center justify-center text-[#64748B] hover:text-[#172B25] dark:hover:text-white hover:bg-[#F7F9FC] dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              onClick={isMobile ? onCloseMobile : undefined}
              title={!isMobile && collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-all ${
                  isActive
                    ? 'bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300 font-semibold'
                    : 'text-[#64748B] dark:text-slate-400 hover:bg-[#F7F9FC] dark:hover:bg-slate-800/70 hover:text-[#172B25] dark:hover:text-slate-100'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#167D5A] dark:bg-emerald-400" />
                  )}
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                      isActive
                        ? 'text-[#167D5A] dark:text-emerald-400'
                        : 'text-[#64748B] dark:text-slate-400 group-hover:text-[#172B25] dark:group-hover:text-slate-100'
                    }`}
                  />
                  {(isMobile || !collapsed) && <span className="truncate">{item.label}</span>}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Plan Pill */}
      {(isMobile || !collapsed) && (
        <div className="p-3 m-3 rounded-2xl border border-[#E5EAE7] dark:border-slate-800 bg-[#F7F9FC] dark:bg-slate-800/50">
          <div className="flex items-center justify-between text-xs font-semibold text-[#172B25] dark:text-slate-100">
            <span>FinMind Workspace</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#E4F4EB] dark:bg-emerald-950 text-[#167D5A] dark:text-emerald-300">
              AI Ready
            </span>
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1 leading-snug">
            Your Money. Your Decisions. Your AI.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:flex flex-col border-r border-[#E5EAE7] dark:border-slate-800 bg-white dark:bg-slate-900 transition-all duration-200 shrink-0 ${
          collapsed ? 'w-[76px]' : 'w-[252px]'
        }`}
      >
        <NavContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-[#172B25]/40 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 w-[268px] max-w-[82vw] bg-white dark:bg-slate-900 border-r border-[#E5EAE7] dark:border-slate-800 h-full shadow-2xl">
            <NavContent isMobile />
          </aside>
        </div>
      )}
    </>
  );
}
