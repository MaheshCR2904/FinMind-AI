import React from 'react';

export default function LoadingSkeleton({ rows = 3, className = '' }) {
  return (
    <div className={`space-y-3 animate-pulse ${className}`} aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 w-full"
        />
      ))}
    </div>
  );
}
