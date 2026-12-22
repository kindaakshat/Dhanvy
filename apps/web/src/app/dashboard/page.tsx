'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { Header } from '@/components/Header';
import { fetchApi } from '@/lib/api';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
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

export default function DashboardOverviewPage() {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchApi<StatsResponse>('/api/stats');
      setStats(data);
      setLastUpdated(new Date());
    } catch (err: any) {
      setError(err?.message || 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const m = stats?.metrics;
  const feed = stats?.liveFeed || [];

  return (
    <AppShell>
      <Header
        title="Dashboard"
        subtitle="Real-time autonomous payment governance, spending controls, and policy telemetry."
        actions={
          <button
            onClick={loadStats}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        }
      />

      <main className="p-6 lg:p-8 max-w-7xl w-full space-y-6">
        {/* Frosted Status & Quick Navigation Bar */}
        <div className="bg-white/80 backdrop-blur-md border border-slate-200/80 rounded-xl px-5 py-3.5 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
            <div>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-900">Policy Engine Active</span>
                <span className="text-slate-300">&bull;</span>
                <span className="font-mono text-[11px] text-slate-500" suppressHydrationWarning>
                  Synced {lastUpdated.toLocaleTimeString()}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Cryptographic agent auth &bull; Atomic daily budget &bull; Hash-chained audit ledger
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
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

        {loading && !stats ? (
          <LoadingState rows={4} />
        ) : error ? (
          <ErrorState message={error} onRetry={loadStats} />
        ) : (
          <>
            {/* 6 Core KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <StatCard
                label="Authorized volume"
                value={`₹${(m?.totalTransactionValueInr ?? 0).toLocaleString()}`}
                hint={`${m?.totalTransactions ?? 0} total authorization requests`}
                icon={<Wallet className="w-4 h-4 text-slate-600" />}
              />
              <StatCard
                label="Allowed transactions"
                value={m?.authorizedTransactions ?? 0}
                hint="Passed mandate & budget checks"
                icon={<ShieldCheck className="w-4 h-4 text-emerald-600" />}
              />
              <StatCard
                label="Blocked transactions"
                value={m?.blockedTransactions ?? 0}
                hint={`₹${(m?.amountBlockedInr ?? 0).toLocaleString()} prevented`}
                icon={<Ban className="w-4 h-4 text-rose-600" />}
              />
              <StatCard
                label="Pending approvals"
                value={m?.pendingApproval ?? 0}
                hint="Awaiting human review"
                icon={<Clock className="w-4 h-4 text-amber-600" />}
              />
              <StatCard
                label="Active agents"
                value={`${m?.activeAgents ?? 0} / ${m?.totalAgents ?? 0}`}
                hint="Registered with API credentials"
                icon={<Bot className="w-4 h-4 text-blue-600" />}
              />
              <StatCard
                label="Active mandates"
                value={`${m?.activeMandates ?? 0} / ${m?.totalMandates ?? m?.activeMandates ?? 0}`}
                hint="Enforced spending policies"
                icon={<FileCheck className="w-4 h-4 text-slate-600" />}
              />
            </div>

            {/* Recent Activity Table */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Recent activity</h2>
                <Link
                  href="/transactions"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <span>View all transactions</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {feed.length === 0 ? (
                <EmptyState
                  title="No transactions yet"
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
                        {feed.slice(0, 10).map((tx) => (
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
