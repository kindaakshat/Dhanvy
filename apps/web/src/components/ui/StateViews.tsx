'use client';

import React from 'react';

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg px-6 py-12 text-center">
      <h3 className="text-sm font-medium text-slate-900">{title}</h3>
      <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="bg-rose-50/60 border border-rose-200 rounded-lg px-4 py-3 flex items-center justify-between gap-4">
      <div className="text-xs text-rose-800">{message}</div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-rose-200 text-rose-700 hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function LoadingState({ rows = 4 }: { rows?: number }) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-4 py-3.5 flex items-center justify-between gap-4 animate-pulse">
          <div className="h-3.5 bg-slate-200 rounded w-1/4" />
          <div className="h-3.5 bg-slate-100 rounded w-1/3" />
          <div className="h-3.5 bg-slate-100 rounded w-16" />
        </div>
      ))}
    </div>
  );
}
