'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Header } from '@/components/Header';
import { fetchApi } from '@/lib/api';
import { StatCard } from '@/components/ui/StatCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { CopyButton } from '@/components/ui/CopyButton';
import { Plus, Search, X, KeyRound, ShieldAlert } from 'lucide-react';

interface AgentRecord {
  id: string;
  name: string;
  description?: string | null;
  status: string;
  apiKeyPrefix?: string | null;
  createdAt?: string;
  mandates?: Array<{ id: string; name: string; version?: number; maxAmount: number; dailyLimit: number; status: string }>;
  _count?: { transactions?: number };
}

export default function AgentsPage() {
  const [agents, setAgents] = useState<AgentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED'>('ALL');

  // Registration modal
  const [showRegister, setShowRegister] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [createdApiKey, setCreatedApiKey] = useState<string | null>(null);

  // Detail drawer
  const [selectedAgent, setSelectedAgent] = useState<AgentRecord | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadAgents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchApi<AgentRecord[]>('/api/agents');
      setAgents(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load agents.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  const filteredAgents = useMemo(() => {
    return agents.filter((a) => {
      const matchesStatus = statusFilter === 'ALL' || a.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        (a.description || '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [agents, search, statusFilter]);

  const totalAgents = agents.length;
  const activeAgents = agents.filter((a) => a.status === 'ACTIVE').length;
  const suspendedAgents = agents.filter((a) => a.status === 'SUSPENDED').length;

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setRegisterError(null);
    try {
      const created = await fetchApi<AgentRecord & { apiKey?: string }>('/api/agents', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
        }),
      });
      setCreatedApiKey(created.apiKey || null);
      setName('');
      setDescription('');
      await loadAgents();
    } catch (err: any) {
      setRegisterError(err?.message || 'Failed to register agent.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (agentId: string, nextStatus: 'ACTIVE' | 'SUSPENDED' | 'REVOKED') => {
    setUpdatingStatus(true);
    try {
      await fetchApi(`/api/agents/${agentId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadAgents();
      setSelectedAgent((prev) => (prev && prev.id === agentId ? { ...prev, status: nextStatus } : prev));
    } catch (err: any) {
      setError(err?.message || 'Failed to update agent status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <AppShell>
      <Header
        title="Agents"
        subtitle="Manage the AI agents authorised to interact with your payment infrastructure."
        actions={
          <button
            onClick={() => {
              setCreatedApiKey(null);
              setRegisterError(null);
              setShowRegister(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register agent</span>
          </button>
        }
      />

      <main className="p-6 lg:p-8 max-w-7xl w-full space-y-6">
        {/* Top Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Total agents" value={totalAgents} />
          <StatCard label="Active agents" value={activeAgents} />
          <StatCard label="Suspended agents" value={suspendedAgents} />
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or ID..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {(['ALL', 'ACTIVE', 'SUSPENDED', 'REVOKED'] as const).map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  statusFilter === status
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {status === 'ALL' ? 'All' : status.charAt(0) + status.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <LoadingState rows={5} />
        ) : error ? (
          <ErrorState message={error} onRetry={loadAgents} />
        ) : filteredAgents.length === 0 ? (
          <EmptyState
            title="No agents registered yet"
            description="Register an AI agent to start defining and controlling its payment permissions."
            action={
              <button
                onClick={() => setShowRegister(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Register agent</span>
              </button>
            }
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                    <th className="py-2.5 px-4">Agent</th>
                    <th className="py-2.5 px-4">Agent ID</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Linked mandate</th>
                    <th className="py-2.5 px-4">Created</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredAgents.map((agent) => {
                    const activeMandate = agent.mandates?.find((m) => m.status === 'ACTIVE') || agent.mandates?.[0];
                    return (
                      <tr
                        key={agent.id}
                        onClick={() => setSelectedAgent(agent)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{agent.name}</div>
                          {agent.description && (
                            <div className="text-[11px] text-slate-500 truncate max-w-xs">{agent.description}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-600">{agent.id}</td>
                        <td className="py-3 px-4">
                          <StatusBadge label={agent.status} />
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {activeMandate ? (
                            <span>
                              {activeMandate.name}{' '}
                              <span className="font-mono text-[11px] text-slate-400">
                                (v{activeMandate.version ?? 1})
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                          {agent.createdAt ? new Date(agent.createdAt).toLocaleDateString() : '—'}
                        </td>
                        <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => setSelectedAgent(agent)}
                            className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Registration Modal */}
      {showRegister && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Register agent</h2>
              <button
                onClick={() => setShowRegister(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdApiKey ? (
              <div className="space-y-4">
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-md flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-900">
                    Copy this API key now. For security, it will not be shown again.
                  </p>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between gap-2">
                  <code className="text-xs font-mono text-slate-900 break-all">{createdApiKey}</code>
                  <CopyButton value={createdApiKey} />
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={() => setShowRegister(false)}
                    className="px-4 py-2 rounded-md text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRegister} className="space-y-4">
                {registerError && <ErrorState message={registerError} />}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Agent name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. ProcurementAgent-01"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Purpose and authorised scope for this agent"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowRegister(false)}
                    className="px-3.5 py-2 rounded-md text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-3.5 py-2 rounded-md text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? 'Registering...' : 'Register agent'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Agent Detail Drawer */}
      {selectedAgent && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 flex justify-end">
          <div className="bg-white border-l border-slate-200 w-full max-w-lg h-full overflow-y-auto p-6 space-y-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">{selectedAgent.name}</h2>
                <p className="text-xs font-mono text-slate-500 mt-0.5">{selectedAgent.id}</p>
              </div>
              <button
                onClick={() => setSelectedAgent(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <StatusBadge label={selectedAgent.status} />
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">API key prefix</span>
                <span className="font-mono text-slate-800 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                  {selectedAgent.apiKeyPrefix || 'Not issued'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Created</span>
                <span className="font-mono text-slate-700">
                  {selectedAgent.createdAt ? new Date(selectedAgent.createdAt).toLocaleString() : '—'}
                </span>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-2">
              <div className="text-xs font-medium text-slate-700">Lifecycle controls</div>
              <div className="flex items-center gap-2">
                {selectedAgent.status !== 'ACTIVE' && selectedAgent.status !== 'REVOKED' && (
                  <button
                    disabled={updatingStatus}
                    onClick={() => handleStatusChange(selectedAgent.id, 'ACTIVE')}
                    className="px-3 py-1.5 rounded-md text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    Activate
                  </button>
                )}
                {selectedAgent.status === 'ACTIVE' && (
                  <button
                    disabled={updatingStatus}
                    onClick={() => handleStatusChange(selectedAgent.id, 'SUSPENDED')}
                    className="px-3 py-1.5 rounded-md text-xs font-medium bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                  >
                    Suspend
                  </button>
                )}
                {selectedAgent.status !== 'REVOKED' && (
                  <button
                    disabled={updatingStatus}
                    onClick={() => handleStatusChange(selectedAgent.id, 'REVOKED')}
                    className="px-3 py-1.5 rounded-md text-xs font-medium bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                  >
                    Revoke permanently
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-2">
              <div className="text-xs font-medium text-slate-700">Linked mandates</div>
              {selectedAgent.mandates && selectedAgent.mandates.length > 0 ? (
                <div className="space-y-2">
                  {selectedAgent.mandates.map((m) => (
                    <div key={m.id} className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-900">{m.name}</span>
                        <StatusBadge label={m.status} />
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        v{m.version ?? 1} &bull; Max ₹{(m.maxAmount / 100).toLocaleString()} &bull; Daily ₹
                        {(m.dailyLimit / 100).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No mandates linked to this agent.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
