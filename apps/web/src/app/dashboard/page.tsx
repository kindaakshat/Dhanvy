'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { Header } from '@/components/Header';
import { fetchApi } from '@/lib/api';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { RefreshCw } from 'lucide-react';

interface StatsResponse {
  metrics: {
    totalTransactions: number;
    authorizedTransactions: number;
    blockedTransactions: number;
    pendingApproval: number;
    totalTransactionValueInr: number;
    activeAgents: number;
    totalAgents: number;
    activeMandates: number;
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

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchApi<StatsResponse>('/api/stats');
      setStats(data);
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
        subtitle="Overview of autonomous payment authorizations, policy enforcement, and pending approvals."
        actions={
          <button
            onClick={loadStats}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        }
      />

      <main className="p-6 lg:p-8 max-w-7xl w-full space-y-6">
        {loading && !stats ? (
          <LoadingState rows={4} />
        ) : error ? (
          <ErrorState message={error} onRetry={loadStats} />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                label="Total transactions"
                value={m?.totalTransactions ?? 0}
                hint={`₹${(m?.totalTransactionValueInr ?? 0).toLocaleString()} authorized volume`}
              />
              <StatCard
                label="Allowed"
                value={m?.authorizedTransactions ?? 0}
                hint="Passed policy & budget checks"
              />
              <StatCard
                label="Blocked"
                value={m?.blockedTransactions ?? 0}
                hint="Stopped by policy enforcement"
              />
              <StatCard
                label="Pending approvals"
                value={m?.pendingApproval ?? 0}
                hint={`${m?.activeAgents ?? 0} active agents • ${m?.activeMandates ?? 0} mandates`}
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Recent activity</h2>
                <Link
                  href="/transactions"
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  View all transactions
                </Link>
              </div>

              {feed.length === 0 ? (
                <EmptyState
                  title="No transactions yet"
                  description="Authorization decisions will appear here once agents submit payment requests."
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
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
