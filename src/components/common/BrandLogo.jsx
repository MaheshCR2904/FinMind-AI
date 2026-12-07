import React from 'react';

export default function BrandLogo({ collapsed = false, size = 'md' }) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-10 w-10' : 'h-9 w-9';
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`${iconSize} rounded-xl bg-[#167D5A] text-white flex items-center justify-center shadow-sm shrink-0`}
      >
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-5 h-5"
          aria-hidden="true"
        >
          {/* Minimal neural-finance monogram */}
          <path
            d="M14 4C9.5 4 6 7.2 6 11.4C6 13.7 7.1 15.7 8.8 17C9.4 17.5 9.8 18.2 9.8 19V20.5C9.8 21.6 10.7 22.5 11.8 22.5H16.2C17.3 22.5 18.2 21.6 18.2 20.5V19C18.2 18.2 18.6 17.5 19.2 17C20.9 15.7 22 13.7 22 11.4C22 7.2 18.5 4 14 4Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M10.5 14.5L13 11.8L15.2 13.6L18 9.8"
            stroke="#E4F4EB"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="9.8" r="1.4" fill="#E4F4EB" />
        </svg>
      </div>
      {!collapsed && (
        <div className="flex flex-col leading-tight">
          <span className="font-display font-bold text-[16px] tracking-tight text-[#172B25] dark:text-[#E8F0ED]">
            FinMind <span className="text-[#167D5A] dark:text-[#34D399]">AI</span>
          </span>
          <span className="text-[10px] font-medium tracking-wide uppercase text-[#64748B] dark:text-slate-400">
            Financial Companion
          </span>
        </div>
      )}
    </div>
  );
}
