'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { Header } from '@/components/Header';
import { fetchApi, verifyAuditChain } from '@/lib/api';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { FadeIn, StaggerContainer, StaggerItem } from '@/components/ui/MotionPrimitives';
import {
  RefreshCw,
  ShieldCheck,
  Ban,
  Clock,
  Bot,
  FileCheck,
  Wallet,
  Binary,
  CheckSquare,
  ArrowUpRight,
  Search,
  Lock,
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
  liveFeed: Array<{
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
  }>;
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
  const allowedPct = totalTx > 0 ? Math.round(((m?.authorizedTransactions || 0) / totalTx) * 100) : 0;
  const blockedPct = totalTx > 0 ? Math.round(((m?.blockedTransactions || 0) / totalTx) * 100) : 0;
  const pendingPct = totalTx > 0 ? Math.max(0, 100 - allowedPct - blockedPct) : 0;

  return (
    <AppShell>
      <Header
        title="Dashboard"
        subtitle="Real-time autonomous payment governance, spending controls, and policy telemetry."
        actions={
          <button
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        }
      />

      <main className="p-6 lg:p-8 max-w-7xl w-full space-y-6">
        {/* Frosted Status & Audit Integrity Bar */}
        <FadeIn y={6} duration={0.35}>
        <div className="bg-white/80 backdrop-blur-md border border-slate-200/80 rounded-xl px-5 py-3.5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
            <div>
              <div className="flex items-center gap-2 text-xs flex-wrap">
                <span className="font-semibold text-slate-900">Policy Engine Active</span>
                <span className="text-slate-300">&bull;</span>
                <span className="font-mono text-[11px] text-slate-500" suppressHydrationWarning>
                  Synced {lastUpdated.toLocaleTimeString()}
                </span>
                {auditStatus && (
                  <>
                    <span className="text-slate-300">&bull;</span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[11px] ${
                        auditStatus.isValid ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      <Lock className="w-3 h-3" />
                      {auditStatus.isValid
                        ? `Audit chain verified (${auditStatus.totalEvents} events)`
                        : 'Audit chain integrity alert'}
                    </span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Cryptographic agent auth &bull; Atomic daily budget &bull; Hash-chained audit ledger
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href="/agents"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80 transition-colors"
            >
              <Bot className="w-3.5 h-3.5 text-slate-500" />
              <span>Agents</span>
            </Link>
            <Link
              href="/mandates"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80 transition-colors"
            >
              <FileCheck className="w-3.5 h-3.5 text-slate-500" />
              <span>Mandates</span>
            </Link>
            <Link
              href="/approvals"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80 transition-colors"
            >
              <CheckSquare className="w-3.5 h-3.5 text-slate-500" />
              <span>Approvals</span>
            </Link>
            <Link
              href="/audit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white transition-colors"
            >
              <Binary className="w-3.5 h-3.5 text-slate-300" />
              <span>Audit Log</span>
            </Link>
          </div>
        </div>
        </FadeIn>

        {loading && !stats ? (
          <LoadingState rows={5} />
        ) : error ? (
          <ErrorState message={error} onRetry={loadDashboard} />
        ) : (
          <>
            {/* 6 Core KPI Cards */}
            <StaggerContainer className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <StaggerItem>
              <StatCard
                label="Authorized volume"
                value={`₹${(m?.totalTransactionValueInr ?? 0).toLocaleString()}`}
                hint={`${totalTx} total authorization requests`}
                icon={<Wallet className="w-4 h-4 text-slate-600" />}
              />
              </StaggerItem>
              <StaggerItem>
              <StatCard
                label="Allowed transactions"
                value={m?.authorizedTransactions ?? 0}
                hint={`${allowedPct}% of total requests`}
                icon={<ShieldCheck className="w-4 h-4 text-emerald-600" />}
              />
              </StaggerItem>
              <StaggerItem>
              <StatCard
                label="Blocked transactions"
                value={m?.blockedTransactions ?? 0}
                hint={`₹${(m?.amountBlockedInr ?? 0).toLocaleString()} prevented`}
                icon={<Ban className="w-4 h-4 text-rose-600" />}
              />
              </StaggerItem>
              <StaggerItem>
              <StatCard
                label="Pending approvals"
                value={m?.pendingApproval ?? 0}
                hint="Awaiting human review"
                icon={<Clock className="w-4 h-4 text-amber-600" />}
              />
              </StaggerItem>
              <StaggerItem>
              <StatCard
                label="Active agents"
                value={`${m?.activeAgents ?? 0} / ${m?.totalAgents ?? 0}`}
                hint="Registered with API credentials"
                icon={<Bot className="w-4 h-4 text-blue-600" />}
              />
              </StaggerItem>
              <StaggerItem>
              <StatCard
                label="Active mandates"
                value={`${m?.activeMandates ?? 0} / ${m?.totalMandates ?? m?.activeMandates ?? 0}`}
                hint="Enforced spending policies"
                icon={<FileCheck className="w-4 h-4 text-slate-600" />}
              />
              </StaggerItem>
            </StaggerContainer>

            {/* Middle Intelligence Row: Decision Breakdown + Pending Approvals */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white/85 backdrop-blur-md border border-slate-200/80 rounded-xl p-5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">Authorization breakdown</h2>
                  <span className="text-xs font-mono text-slate-500">{totalTx} requests</span>
                </div>

                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                  <div
                    className="bg-emerald-600 h-full transition-all"
                    style={{ width: `${allowedPct}%` }}
                    title={`Allowed: ${allowedPct}%`}
                  />
                  <div
                    className="bg-rose-600 h-full transition-all"
                    style={{ width: `${blockedPct}%` }}
                    title={`Blocked: ${blockedPct}%`}
                  />
                  <div
                    className="bg-amber-500 h-full transition-all"
                    style={{ width: `${pendingPct}%` }}
                    title={`Pending approval: ${pendingPct}%`}
                  />
                </div>

                <div className="grid grid-cols-3 gap-3 pt-1 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="flex items-center gap-1.5 text-slate-500">
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                      <span>Allowed</span>
                    </div>
                    <div className="mt-1 font-mono font-semibold text-slate-900">{allowedPct}%</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="flex items-center gap-1.5 text-slate-500">
                      <span className="w-2 h-2 rounded-full bg-rose-600" />
                      <span>Blocked</span>
                    </div>
                    <div className="mt-1 font-mono font-semibold text-slate-900">{blockedPct}%</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="flex items-center gap-1.5 text-slate-500">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      <span>Approval</span>
                    </div>
                    <div className="mt-1 font-mono font-semibold text-slate-900">{pendingPct}%</div>
                  </div>
                </div>
              </div>

              <div className="bg-white/85 backdrop-blur-md border border-slate-200/80 rounded-xl p-5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">Approval queue</h2>
                  <Link
                    href="/approvals"
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    <span>Open inbox</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {approvals.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    No pending human approvals. All queued requests are resolved.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {approvals.slice(0, 3).map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-medium text-slate-900">
                            {item.transaction?.agent?.name || 'Agent'} &rarr; {item.transaction?.merchant || 'Merchant'}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-xs">
                            {item.reason || 'Exceeds approval threshold'}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-medium text-slate-900">
                            ₹{((item.transaction?.amount || 0) / 100).toLocaleString()}
                          </div>
                          <StatusBadge label={item.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Recent Activity Ledger */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-slate-900">Recent activity</h2>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative w-56">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter agent, merchant, ID..."
                      className="w-full pl-8 pr-2.5 py-1 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
                    />
                  </div>
                  {(['ALL', 'APPROVED', 'BLOCKED', 'REVIEW'] as const).map((d) => (
                    <button
                      key={d}
                      onClick={() => setDecisionFilter(d)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        decisionFilter === d
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {d === 'ALL' ? 'All' : d === 'APPROVED' ? 'Allowed' : d === 'BLOCKED' ? 'Blocked' : 'Review'}
                    </button>
                  ))}
                </div>
              </div>

              {filteredFeed.length === 0 ? (
                <EmptyState
                  title="No matching transactions"
                  description="Authorization decisions will appear here once agents submit payment requests."
                />
              ) : (
                <div className="bg-white/85 backdrop-blur-md border border-slate-200/80 rounded-xl overflow-hidden shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)]">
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
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredFeed.slice(0, 10).map((tx) => (
                          <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                              {tx.id.slice(0, 12)}...
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-900">
                              {tx.agentName || tx.agentId}
                            </td>
                            <td className="py-3 px-4 text-slate-700">{tx.merchant}</td>
                            <td className="py-3 px-4 font-mono text-slate-900">
                              ₹{(tx.amount / 100).toLocaleString()}
                            </td>
                            <td className="py-3 px-4">
                              <StatusBadge label={tx.decision} />
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                              {new Date(tx.createdAt).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </AppShell>
  );
}
