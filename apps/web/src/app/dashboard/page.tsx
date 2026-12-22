'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { AppShell } from '@/components/AppShell';
import { Header } from '@/components/Header';
import { fetchApi, verifyAuditChain } from '@/lib/api';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { CopyButton } from '@/components/ui/CopyButton';
import { FadeIn } from '@/components/ui/MotionPrimitives';
import {
  AnimatedNumber,
  DecisionDonutChart,
  FeedTx,
  MerchantExposureCard,
  PolicyPipelineStrip,
  TransactionVolumeChart,
} from '@/components/dashboard/DashboardCharts';
import {
  RefreshCw,
  ArrowUpRight,
  Search,
  X,
  ShieldCheck,
  Ban,
  Clock,
  CheckSquare,
  FileCheck,
  Bot,
  Binary,
} from 'lucide-react';

interface StatsResponse {
  metrics: {
    totalTransactions: number;
    authorizedTransactions: number;
    blockedTransactions: number;
    pendingApproval: number;
    totalTransactionValueInr: number;
    amountBlockedInr?: number;
    activeAgents: number;
    totalAgents: number;
    activeMandates: number;
    totalMandates?: number;
  };
  liveFeed: FeedTx[];
}

interface ApprovalItem {
  id: string;
  status: string;
  reason?: string;
  transaction?: {
    id: string;
    merchant: string;
    amount: number;
    agent?: { name: string };
  };
}

export default function DashboardOverviewPage() {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [auditStatus, setAuditStatus] = useState<{ isValid: boolean; totalEvents: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [search, setSearch] = useState('');
  const [decisionFilter, setDecisionFilter] = useState<'ALL' | 'APPROVED' | 'BLOCKED' | 'REVIEW'>('ALL');
  const [selectedTx, setSelectedTx] = useState<FeedTx | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsData, approvalsData, auditData] = await Promise.all([
        fetchApi<StatsResponse>('/api/stats'),
        fetchApi<ApprovalItem[]>('/api/approvals').catch(() => []),
        verifyAuditChain().catch(() => null),
      ]);
      setStats(statsData);
      setApprovals(Array.isArray(approvalsData) ? approvalsData : []);
      setAuditStatus(auditData);
      setLastUpdated(new Date());
    } catch (err: any) {
      setError(err?.message || 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedTx(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const m = stats?.metrics;
  const feed = stats?.liveFeed || [];

  const filteredFeed = useMemo(() => {
    return feed.filter((tx) => {
      const matchesDecision = decisionFilter === 'ALL' || tx.decision === decisionFilter;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        tx.id.toLowerCase().includes(q) ||
        (tx.agentName || tx.agentId).toLowerCase().includes(q) ||
        tx.merchant.toLowerCase().includes(q) ||
        (tx.product || '').toLowerCase().includes(q);
      return matchesDecision && matchesQuery;
    });
  }, [feed, search, decisionFilter]);

  const totalTx = m?.totalTransactions || 0;
  const allowedCount = m?.authorizedTransactions || 0;
  const blockedCount = m?.blockedTransactions || 0;
  const pendingCount = m?.pendingApproval || 0;
  const approvalRate = totalTx > 0 ? Math.round((allowedCount / totalTx) * 100) : 0;

  return (
    <AppShell>
      <Header
        title="Dashboard"
        subtitle="Control plane for autonomous payment authorization, spending limits, and audit integrity."
        actions={
          <div className="flex items-center gap-2">
            <span className="hidden md:inline-block font-mono text-[11px] text-slate-400 mr-1" suppressHydrationWarning>
              Synced {lastUpdated.toLocaleTimeString()}
            </span>
            <button
              onClick={loadDashboard}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        }
      />

      <main className="p-6 lg:p-8 max-w-7xl w-full space-y-6">
        {loading && !stats ? (
          <LoadingState rows={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={loadDashboard} />
        ) : (
          <>
            {/* HERO BENTO ROW: Obsidian Financial Anchor + Decision Donut */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <FadeIn y={8} duration={0.4} className="lg:col-span-7">
                <div className="relative overflow-hidden h-full rounded-2xl bg-slate-950 text-white border border-slate-800 p-6 flex flex-col justify-between shadow-[0_8px_30px_rgba(15,23,42,0.12)]">
                  {/* Subtle steel-blue directional light */}
                  <div
                    className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-20"
                    style={{
                      background: 'radial-gradient(circle, #38bdf8 0%, transparent 70%)',
                    }}
                  />

                  <div className="relative flex items-start justify-between gap-4">
                    <div>
                      <div className="inline-flex items-center gap-2 text-xs text-slate-400 font-medium">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span>Authorized payment volume</span>
                      </div>
                      <div className="mt-2.5 text-4xl sm:text-5xl font-semibold tracking-tight font-mono tabular-nums text-white">
                        <AnimatedNumber value={m?.totalTransactionValueInr ?? 0} prefix="₹" />
                      </div>
                      <p className="mt-2 text-xs text-slate-400">
                        {totalTx} total requests evaluated &bull; {approvalRate}% pass rate
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className="px-2.5 py-1 rounded-md text-[11px] font-mono bg-slate-900 border border-slate-700/80 text-slate-300">
                        INR &bull; Sandbox
                      </span>
                    </div>
                  </div>

                  <div className="relative mt-8 pt-5 border-t border-slate-800/90 grid grid-cols-3 gap-4">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Ban className="w-3.5 h-3.5 text-rose-400" />
                        <span>Prevented</span>
                      </div>
                      <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-white">
                        <AnimatedNumber value={m?.amountBlockedInr ?? 0} prefix="₹" />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Allowed</span>
                      </div>
                      <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-white">
                        <AnimatedNumber value={allowedCount} />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Clock className="w-3.5 h-3.5 text-amber-400" />
                        <span>Pending review</span>
                      </div>
                      <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-white">
                        <AnimatedNumber value={pendingCount} />
                      </div>
                    </div>
                  </div>
                </div>
              </FadeIn>

              <FadeIn y={8} delay={0.06} duration={0.4} className="lg:col-span-5">
                <div className="h-full bg-white border border-slate-200 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Decision outcomes</h2>
                      <p className="text-xs text-slate-500 mt-0.5">Live policy evaluation split</p>
                    </div>
                    <Link
                      href="/audit"
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      <span>Audit</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  <DecisionDonutChart
                    allowed={allowedCount}
                    blocked={blockedCount}
                    pending={pendingCount}
                  />
                </div>
              </FadeIn>
            </div>

            {/* POLICY ENFORCEMENT PIPELINE STRIP */}
            <FadeIn y={8} delay={0.1} duration={0.4}>
              <PolicyPipelineStrip
                activeAgents={m?.activeAgents ?? 0}
                totalAgents={m?.totalAgents ?? 0}
                activeMandates={m?.activeMandates ?? 0}
                auditEvents={auditStatus?.totalEvents ?? null}
                auditValid={auditStatus ? auditStatus.isValid : null}
              />
            </FadeIn>

            {/* CHARTS BENTO ROW: Transaction Volume + Merchant Exposure */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <FadeIn y={8} delay={0.14} duration={0.4} className="lg:col-span-7">
                <div className="h-full bg-white border border-slate-200 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Authorization activity</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Request amounts across recent evaluations
                      </p>
                    </div>
                    <Link
                      href="/transactions"
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      <span>Full ledger</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                  <TransactionVolumeChart
                    transactions={feed}
                    onSelect={(tx) => setSelectedTx(tx)}
                  />
                </div>
              </FadeIn>

              <FadeIn y={8} delay={0.18} duration={0.4} className="lg:col-span-5">
                <div className="h-full bg-white border border-slate-200 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Merchant exposure</h2>
                      <p className="text-xs text-slate-500 mt-0.5">Volume distribution by counterparty</p>
                    </div>
                    <Link
                      href="/mandates"
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      <span>Allowlists</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                  <MerchantExposureCard transactions={feed} />
                </div>
              </FadeIn>
            </div>

            {/* BOTTOM ROW: Approval Queue + Quick Controls */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <FadeIn y={8} delay={0.22} duration={0.4} className="lg:col-span-8">
                <div className="h-full bg-white border border-slate-200 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Human approval queue</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Transactions paused pending explicit operator sign-off
                      </p>
                    </div>
                    <Link
                      href="/approvals"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors"
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>Review inbox</span>
                    </Link>
                  </div>

                  {approvals.length === 0 ? (
                    <div className="py-8 text-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 text-xs text-slate-500">
                      All queued requests are resolved. Zero pending approvals.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {approvals.slice(0, 4).map((item) => (
                        <div key={item.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 truncate">
                              {item.transaction?.agent?.name || 'Agent'} &rarr; {item.transaction?.merchant || 'Merchant'}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate max-w-md mt-0.5">
                              {item.reason || 'Exceeds mandate approval threshold'}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              ₹{((item.transaction?.amount || 0) / 100).toLocaleString('en-IN')}
                            </span>
                            <StatusBadge label={item.status} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </FadeIn>

              <FadeIn y={8} delay={0.25} duration={0.4} className="lg:col-span-4">
                <div className="h-full bg-white border border-slate-200 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Control plane actions</h2>
                    <p className="text-xs text-slate-500 mt-0.5">Direct access to core subsystems</p>
                  </div>
                  <div className="space-y-2">
                    {[
                      { label: 'Manage agents', desc: 'Register keys & revoke access', href: '/agents', icon: Bot },
                      { label: 'Spending mandates', desc: 'Versioned limits & merchants', href: '/mandates', icon: FileCheck },
                      { label: 'Audit log', desc: 'Verify SHA-256 chain integrity', href: '/audit', icon: Binary },
                    ].map((action) => {
                      const Icon = action.icon;
                      return (
                        <Link
                          key={action.href}
                          href={action.href}
                          className="flex items-center justify-between p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-slate-100/80 hover:border-slate-300 transition-colors group"
                        >
                          <div className="flex items-center gap-3">
                            <span className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700">
                              <Icon className="w-4 h-4" />
                            </span>
                            <div>
                              <div className="text-xs font-semibold text-slate-900">{action.label}</div>
                              <div className="text-[11px] text-slate-500">{action.desc}</div>
                            </div>
                          </div>
                          <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 transition-colors" />
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </FadeIn>
            </div>

            {/* RECENT ACTIVITY LEDGER */}
            <FadeIn y={8} delay={0.28} duration={0.4} className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Recent activity</h2>
                  <p className="text-xs text-slate-500">Click any transaction to inspect full details</p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative w-56">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search agent, merchant, ID..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
                    />
                  </div>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200">
                    {([
                      { key: 'ALL', label: 'All' },
                      { key: 'APPROVED', label: 'Allowed' },
                      { key: 'BLOCKED', label: 'Blocked' },
                      { key: 'REVIEW', label: 'Review' },
                    ] as const).map((tab) => (
                      <button
                        key={tab.key}
                        onClick={() => setDecisionFilter(tab.key)}
                        className={`relative px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          decisionFilter === tab.key ? 'text-slate-900' : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        {decisionFilter === tab.key && (
                          <motion.span
                            layoutId="dashboardFilterPill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 bg-white rounded-md shadow-2xs border border-slate-200/80"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredFeed.length === 0 ? (
                <EmptyState
                  title="No matching transactions"
                  description="Authorization decisions will appear here once agents submit payment requests."
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                          <th className="py-2.5 px-4">Transaction ID</th>
                          <th className="py-2.5 px-4">Agent</th>
                          <th className="py-2.5 px-4">Merchant</th>
                          <th className="py-2.5 px-4">Amount</th>
                          <th className="py-2.5 px-4">Decision</th>
                          <th className="py-2.5 px-4">Timestamp</th>
                          <th className="py-2.5 px-4 text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredFeed.slice(0, 12).map((tx) => (
                          <tr
                            key={tx.id}
                            onClick={() => setSelectedTx(tx)}
                            className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                          >
                            <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                              {tx.id.slice(0, 12)}...
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-900">
                              {tx.agentName || tx.agentId}
                            </td>
                            <td className="py-3 px-4 text-slate-700">{tx.merchant}</td>
                            <td className="py-3 px-4 font-mono font-semibold text-slate-900 tabular-nums">
                              ₹{(tx.amount / 100).toLocaleString('en-IN')}
                            </td>
                            <td className="py-3 px-4">
                              <StatusBadge label={tx.decision} />
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                              {new Date(tx.createdAt).toLocaleString()}
                            </td>
                            <td className="py-3 px-4 text-right text-slate-400">
                              <ArrowUpRight className="w-3.5 h-3.5 inline-block" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </FadeIn>
          </>
        )}
      </main>

      {/* TRANSACTION INSPECTOR SLIDE-OVER DRAWER */}
      <AnimatePresence>
        {selectedTx && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedTx(null)}
              className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-md bg-white border-l border-slate-200 shadow-2xl p-6 overflow-y-auto space-y-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-[11px] font-medium text-slate-500">Transaction record</span>
                  <h2 className="text-base font-semibold text-slate-900 mt-0.5">{selectedTx.merchant}</h2>
                  <div className="mt-2">
                    <StatusBadge label={selectedTx.decision} />
                  </div>
                </div>
                <button
                  onClick={() => setSelectedTx(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 text-white">
                <div className="text-[11px] text-slate-400">Requested amount</div>
                <div className="text-3xl font-semibold font-mono tabular-nums mt-1">
                  ₹{(selectedTx.amount / 100).toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] text-slate-400 font-mono mt-1">
                  {selectedTx.currency || 'INR'} &bull; Status: {selectedTx.status}
                </div>
              </div>

              <div className="space-y-3 text-xs border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Transaction ID</span>
                  <div className="flex items-center gap-2">
                    <code className="font-mono text-[11px] text-slate-800">
                      {selectedTx.id.slice(0, 14)}...
                    </code>
                    <CopyButton value={selectedTx.id} label="Copy" />
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Agent</span>
                  <span className="font-medium text-slate-900">{selectedTx.agentName || selectedTx.agentId}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Merchant</span>
                  <span className="font-medium text-slate-900">{selectedTx.merchant}</span>
                </div>
                {selectedTx.product && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Product</span>
                    <span className="text-slate-800 text-right max-w-[220px] truncate">{selectedTx.product}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Timestamp</span>
                  <span className="font-mono text-[11px] text-slate-700">
                    {new Date(selectedTx.createdAt).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4 flex gap-2">
                <Link
                  href="/transactions"
                  className="flex-1 text-center px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors"
                >
                  Open full ledger
                </Link>
                <Link
                  href="/audit"
                  className="flex-1 text-center px-3.5 py-2 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Inspect audit trail
                </Link>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </AppShell>
  );
}
