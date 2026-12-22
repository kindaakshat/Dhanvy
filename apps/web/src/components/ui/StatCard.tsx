'use client';

import React from 'react';

export function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="bg-white/85 backdrop-blur-md border border-slate-200/80 rounded-xl px-4 py-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] hover:border-slate-300 transition-colors">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        {icon && (
          <span className="w-7 h-7 rounded-lg bg-slate-100/80 border border-slate-200/70 flex items-center justify-center text-slate-600 shrink-0">
            {icon}
          </span>
        )}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}
