'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion, useSpring, useTransform } from 'framer-motion';
import { KeyRound, FileCheck, ShieldCheck, Lock, ChevronRight } from 'lucide-react';

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function AnimatedNumber({
  value,
  prefix = '',
  suffix = '',
  format = (n: number) => Math.round(n).toLocaleString('en-IN'),
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  format?: (n: number) => string;
}) {
  const spring = useSpring(0, { stiffness: 90, damping: 20, mass: 0.8 });
  const display = useTransform(spring, (latest) => `${prefix}${format(latest)}${suffix}`);

  useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  return <motion.span>{display}</motion.span>;
}

export function DecisionDonutChart({
  allowed,
  blocked,
  pending,
}: {
  allowed: number;
  blocked: number;
  pending: number;
}) {
  const total = allowed + blocked + pending;
  const [hovered, setHovered] = useState<'allowed' | 'blocked' | 'pending' | null>(null);

  const radius = 56;
  const stroke = 14;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    if (total === 0) return [];
    const items = [
      { key: 'allowed' as const, label: 'Allowed', value: allowed, color: '#059669', dot: 'bg-emerald-600' },
      { key: 'blocked' as const, label: 'Blocked', value: blocked, color: '#e11d48', dot: 'bg-rose-600' },
      { key: 'pending' as const, label: 'Pending', value: pending, color: '#d97706', dot: 'bg-amber-600' },
    ];
    let offset = 0;
    return items.map((item) => {
      const pct = item.value / total;
      const length = pct * circumference;
      const current = {
        ...item,
        pct: Math.round(pct * 100),
        dashArray: `${length} ${circumference - length}`,
        dashOffset: -offset,
      };
      offset += length;
      return current;
    });
  }, [allowed, blocked, pending, total, circumference]);

  const activeSeg = hovered ? segments.find((s) => s.key === hovered) : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6 h-full justify-between">
      <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth={stroke}
          />
          {segments.map((seg, i) => (
            <motion.circle
              key={seg.key}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={hovered === seg.key ? stroke + 3 : stroke}
              strokeDasharray={seg.dashArray}
              strokeDashoffset={seg.dashOffset}
              strokeLinecap="butt"
              initial={{ opacity: 0, pathLength: 0 }}
              animate={{ opacity: hovered && hovered !== seg.key ? 0.35 : 1, pathLength: 1 }}
              transition={{ duration: 0.7, delay: i * 0.08, ease: EASE_OUT_EXPO }}
              onMouseEnter={() => setHovered(seg.key)}
              onMouseLeave={() => setHovered(null)}
              className="cursor-pointer transition-all duration-200"
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-2xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums leading-none">
            {activeSeg ? activeSeg.value : total}
          </span>
          <span className="text-[11px] font-medium text-slate-500 mt-1">
            {activeSeg ? `${activeSeg.label} (${activeSeg.pct}%)` : 'Total'}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {([
          { key: 'allowed' as const, label: 'Allowed', value: allowed, dot: 'bg-emerald-600', pct: total > 0 ? Math.round((allowed / total) * 100) : 0 },
          { key: 'blocked' as const, label: 'Blocked', value: blocked, dot: 'bg-rose-600', pct: total > 0 ? Math.round((blocked / total) * 100) : 0 },
          { key: 'pending' as const, label: 'Pending review', value: pending, dot: 'bg-amber-600', pct: total > 0 ? Math.round((pending / total) * 100) : 0 },
        ]).map((row) => (
          <div
            key={row.key}
            onMouseEnter={() => setHovered(row.key)}
            onMouseLeave={() => setHovered(null)}
            className={`flex items-center justify-between px-3 py-2 rounded-lg border transition-colors cursor-default ${
              hovered === row.key
                ? 'bg-slate-50 border-slate-300'
                : 'bg-white border-slate-100 hover:border-slate-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span className={`w-2.5 h-2.5 rounded-sm ${row.dot}`} />
              <span className="text-xs font-medium text-slate-700">{row.label}</span>
            </div>
            <div className="flex items-center gap-2.5 font-mono text-xs tabular-nums">
              <span className="text-slate-900 font-semibold">{row.value}</span>
              <span className="text-slate-400 w-9 text-right">{row.pct}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export interface FeedTx {
  id: string;
  agentName?: string;
  agentId: string;
  merchant: string;
  product?: string;
  amount: number;
  currency?: string;
  decision: string;
  status: string;
  createdAt: string;
}

export function TransactionVolumeChart({
  transactions,
  onSelect,
}: {
  transactions: FeedTx[];
  onSelect: (tx: FeedTx) => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const ordered = useMemo(() => {
    return [...transactions]
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .slice(-14);
  }, [transactions]);

  const maxAmount = Math.max(1, ...ordered.map((t) => t.amount));

  if (ordered.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
        No transaction history yet. Chart populates automatically as agents transact.
      </div>
    );
  }

  const activeTx = hoveredIdx !== null ? ordered[hoveredIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs min-h-[20px]">
        {activeTx ? (
          <div className="flex items-center gap-2 text-slate-700 flex-wrap">
            <span className="font-medium text-slate-900">{activeTx.merchant}</span>
            <span className="text-slate-300">/</span>
            <span className="text-slate-500">{activeTx.agentName || activeTx.agentId}</span>
            <span className="font-mono font-semibold text-slate-900">
              ₹{(activeTx.amount / 100).toLocaleString('en-IN')}
            </span>
          </div>
        ) : (
          <span className="text-slate-500">Latest {ordered.length} authorization requests (hover or click bar)</span>
        )}
        <span className="font-mono text-[11px] text-slate-400">
          Max ₹{(maxAmount / 100).toLocaleString('en-IN')}
        </span>
      </div>

      <div className="relative h-44 flex items-end gap-2 pt-4 pb-1 px-1 border-b border-slate-200">
        {/* Subtle horizontal guide lines */}
        <div className="absolute inset-x-0 top-4 border-t border-dashed border-slate-100 pointer-events-none" />
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-100 pointer-events-none" />

        {ordered.map((tx, idx) => {
          const pct = Math.max(8, Math.round((tx.amount / maxAmount) * 100));
          const isApproved = tx.decision === 'APPROVED';
          const isBlocked = tx.decision === 'BLOCKED';
          const barColor = isApproved
            ? 'bg-emerald-600'
            : isBlocked
            ? 'bg-rose-600'
            : 'bg-amber-500';
          const isHovered = hoveredIdx === idx;

          return (
            <div
              key={tx.id}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSelect(tx)}
              className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer relative"
            >
              <motion.div
                initial={{ height: 0, opacity: 0.4 }}
                animate={{
                  height: `${pct}%`,
                  opacity: hoveredIdx !== null && !isHovered ? 0.35 : 1,
                }}
                transition={{ duration: 0.55, delay: idx * 0.03, ease: EASE_OUT_EXPO }}
                className={`w-full max-w-[34px] rounded-t-md ${barColor} transition-shadow ${
                  isHovered ? 'ring-2 ring-slate-900/15 shadow-sm' : ''
                }`}
              />
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
        <span>{new Date(ordered[0].createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
        <div className="flex items-center gap-3 font-sans">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-emerald-600" />
            Allowed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-rose-600" />
            Blocked
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-xs bg-amber-500" />
            Review
          </span>
        </div>
        <span>{new Date(ordered[ordered.length - 1].createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
      </div>
    </div>
  );
}

export function MerchantExposureCard({ transactions }: { transactions: FeedTx[] }) {
  const merchants = useMemo(() => {
    const map = new Map<string, { name: string; total: number; count: number; blocked: number }>();
    for (const tx of transactions) {
      const key = tx.merchant || 'Unknown';
      const entry = map.get(key) || { name: key, total: 0, count: 0, blocked: 0 };
      entry.total += tx.amount;
      entry.count += 1;
      if (tx.decision === 'BLOCKED') entry.blocked += 1;
      map.set(key, entry);
    }
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [transactions]);

  const maxTotal = Math.max(1, ...merchants.map((m) => m.total));

  if (merchants.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
        No merchant activity recorded yet.
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {merchants.map((m, idx) => {
        const pct = Math.max(6, Math.round((m.total / maxTotal) * 100));
        return (
          <div key={m.name} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-medium text-slate-900 truncate">{m.name}</span>
                <span className="text-[11px] text-slate-400 font-mono shrink-0">
                  {m.count} req{m.count === 1 ? '' : 's'}
                </span>
                {m.blocked > 0 && (
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                    {m.blocked} blocked
                  </span>
                )}
              </div>
              <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                ₹{(m.total / 100).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.6, delay: idx * 0.06, ease: EASE_OUT_EXPO }}
                className="h-full rounded-full bg-slate-800"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function PolicyPipelineStrip({
  activeAgents,
  totalAgents,
  activeMandates,
  auditEvents,
  auditValid,
}: {
  activeAgents: number;
  totalAgents: number;
  activeMandates: number;
  auditEvents: number | null;
  auditValid: boolean | null;
}) {
  const gates = [
    {
      step: '01',
      title: 'Agent identity',
      value: `${activeAgents} / ${totalAgents} active`,
      detail: 'API key hash & status',
      icon: KeyRound,
      tone: 'text-slate-900',
    },
    {
      step: '02',
      title: 'Mandate policy',
      value: `${activeMandates} active`,
      detail: 'Versioned limits & allowlist',
      icon: FileCheck,
      tone: 'text-slate-900',
    },
    {
      step: '03',
      title: 'Atomic budget',
      value: 'Enforced',
      detail: 'Conditional DB reservation',
      icon: ShieldCheck,
      tone: 'text-emerald-700',
    },
    {
      step: '04',
      title: 'Audit ledger',
      value:
        auditValid === null
          ? 'Checking...'
          : auditValid
          ? `${auditEvents ?? 0} verified`
          : 'Integrity alert',
      detail: 'SHA-256 hash chain',
      icon: Lock,
      tone: auditValid === false ? 'text-rose-700' : 'text-emerald-700',
    },
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-stretch">
        {gates.map((gate, i) => {
          const Icon = gate.icon;
          return (
            <div key={gate.step} className="relative flex items-center">
              <div className="flex-1 flex items-start gap-3 p-3 rounded-lg bg-slate-50/70 border border-slate-200/70 hover:border-slate-300 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0 shadow-2xs">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-slate-400">{gate.step}</span>
                    <span className="text-xs font-medium text-slate-600 truncate">{gate.title}</span>
                  </div>
                  <div className={`text-sm font-semibold font-mono tabular-nums mt-0.5 ${gate.tone}`}>
                    {gate.value}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate">{gate.detail}</div>
                </div>
              </div>
              {i < gates.length - 1 && (
                <ChevronRight className="w-4 h-4 text-slate-300 hidden lg:block shrink-0 ml-1 -mr-2" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
