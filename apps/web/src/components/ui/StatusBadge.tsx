'use client';

import React from 'react';

type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

const TONE_STYLES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
  info: 'bg-blue-50 text-blue-700 border-blue-200',
};

const DOT_STYLES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-400',
  success: 'bg-emerald-600',
  warning: 'bg-amber-600',
  danger: 'bg-rose-600',
  info: 'bg-blue-600',
};

export function inferTone(status: string): BadgeTone {
  const s = (status || '').toUpperCase();
  if (['ACTIVE', 'ALLOW', 'ALLOWED', 'APPROVED', 'SUCCESS', 'COMPLETED', 'VALID', 'VERIFIED'].includes(s)) {
    return 'success';
  }
  if (['SUSPENDED', 'REQUIRE_APPROVAL', 'REQUIRES_APPROVAL', 'PENDING', 'PENDING_APPROVAL', 'PENDING_HUMAN_APPROVAL', 'REVIEW'].includes(s)) {
    return 'warning';
  }
  if (['REVOKED', 'DENY', 'DENIED', 'BLOCKED', 'REJECTED', 'FAILED', 'EXPIRED', 'TAMPERED'].includes(s)) {
    return 'danger';
  }
  return 'neutral';
}

export function StatusBadge({
  label,
  tone,
  showDot = true,
}: {
  label: string;
  tone?: BadgeTone;
  showDot?: boolean;
}) {
  const resolved = tone || inferTone(label);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium border ${TONE_STYLES[resolved]}`}
    >
      {showDot && <span className={`w-1.5 h-1.5 rounded-full ${DOT_STYLES[resolved]}`} />}
      <span>{label}</span>
    </span>
  );
}
