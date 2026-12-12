'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { toast } from 'sonner';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Radio,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  RotateCcw,
  Mail,
  MessageSquare,
  Smartphone,
  Bell,
} from 'lucide-react';

interface AdminNotificationsClientProps {
  initialStats: any;
  initialLogs: any[];
  initialMeta: any;
}

export function AdminNotificationsClient({
  initialStats,
  initialLogs,
  initialMeta,
}: AdminNotificationsClientProps) {
  const [stats, setStats] = useState<any>(initialStats || {});
  const [logs, setLogs] = useState<any[]>(initialLogs || []);
  const [meta, setMeta] = useState<any>(initialMeta || { page: 1, totalPages: 1, total: 0 });
  const [channel, setChannel] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      q.set('page', String(page));
      q.set('limit', '20');
      if (channel) q.set('channel', channel);
      if (status) q.set('status', status);

      const [statsRes, logsRes] = await Promise.all([
        fetch('/api/notifications/admin/stats', { cache: 'no-store' }),
        fetch(`/api/notifications/admin/logs?${q.toString()}`, { cache: 'no-store' }),
      ]);

      if (statsRes.ok) {
        const sj = await statsRes.json();
        setStats(sj?.data || {});
      }
      if (logsRes.ok) {
        const lj = await logsRes.json();
        setLogs(lj?.data || []);
        setMeta(lj?.meta || { page: 1, totalPages: 1, total: 0 });
      }
    } finally {
      setLoading(false);
    }
  }, [page, channel, status]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRetry = async (id: string) => {
    try {
      setRetryingId(id);
      const res = await fetch(`/api/notifications/admin/${id}/retry`, {
        method: 'POST',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || 'Retry failed');
      toast.success(json?.message || 'Retry triggered');
      await loadData();
    } catch (err: any) {
      toast.error('Retry failed', { description: err?.message });
    } finally {
      setRetryingId(null);
    }
  };

  const getChannelIcon = (ch: string) => {
    switch (ch) {
      case 'EMAIL':
        return <Mail className="w-3.5 h-3.5 text-blue-600" />;
      case 'WHATSAPP':
        return <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />;
      case 'SMS':
        return <Smartphone className="w-3.5 h-3.5 text-indigo-600" />;
      default:
        return <Bell className="w-3.5 h-3.5 text-slate-600" />;
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-[#0066cc] border border-blue-100">
            <Radio className="w-3.5 h-3.5" />
            <span>Multi-Channel Notification Telemetry</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Delivery Monitor (Email, WhatsApp & SMS)
          </h1>
          <p className="text-sm text-slate-500">
            Inspect outbound notification deliveries, provider failure codes, and manually retry failed messages.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={loadData}
          disabled={loading}
          className="rounded-xl text-xs font-bold h-10"
        >
          <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <span className="text-xs font-bold text-slate-500">Total Dispatches</span>
          <p className="text-3xl font-black text-slate-900 mt-1">{stats.total ?? 0}</p>
        </Card>
        <Card className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-xs">
          <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Delivered / Sent
          </span>
          <p className="text-3xl font-black text-emerald-900 mt-1">{stats.successful ?? 0}</p>
        </Card>
        <Card className="rounded-2xl border border-rose-200 bg-rose-50/40 p-5 shadow-xs">
          <span className="text-xs font-bold text-rose-700 flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5" /> Failed Deliveries
          </span>
          <p className="text-3xl font-black text-rose-900 mt-1">{stats.failed ?? 0}</p>
        </Card>
        <Card className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-xs">
          <span className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Retry Pending
          </span>
          <p className="text-3xl font-black text-amber-900 mt-1">{stats.retryPending ?? 0}</p>
        </Card>
      </div>

      {/* Delivery Table */}
      <Card className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-extrabold text-slate-900">Delivery Logs</h2>
          <div className="flex flex-wrap gap-2">
            <select
              value={channel}
              onChange={(e) => {
                setChannel(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="">All Channels</option>
              <option value="EMAIL">Email</option>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="SMS">SMS</option>
              <option value="IN_APP">In-App</option>
            </select>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="">All Statuses</option>
              <option value="DELIVERED">Delivered</option>
              <option value="SENT">Sent</option>
              <option value="FAILED">Failed</option>
              <option value="RETRY_PENDING">Retry Pending</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                <th className="py-3 pr-3">Channel</th>
                <th className="py-3 pr-3">Event</th>
                <th className="py-3 pr-3">Destination</th>
                <th className="py-3 pr-3">Status</th>
                <th className="py-3 pr-3">Error Reason</th>
                <th className="py-3 pr-3">Created</th>
                <th className="py-3 text-right">Retry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No notification delivery logs found.
                  </td>
                </tr>
              ) : (
                logs.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                        {getChannelIcon(d.channel)}
                        {d.channel}
                      </span>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap font-semibold text-slate-700">
                      {d.eventType}
                    </td>
                    <td className="py-3 pr-3 font-mono text-[11px] text-slate-600">
                      {d.destination}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                          d.status === 'FAILED'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : d.status === 'RETRY_PENDING'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {d.status}
                      </span>
                    </td>
                    <td className="py-3 pr-3 max-w-xs text-rose-700 truncate">
                      {d.errorMessage || d.errorCode || '—'}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap font-mono text-[11px] text-slate-500">
                      {d.createdAt ? new Date(d.createdAt).toLocaleString() : '—'}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      {(d.status === 'FAILED' || d.status === 'RETRY_PENDING') && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={retryingId === d.id}
                          onClick={() => handleRetry(d.id)}
                          className="h-7 text-[11px] font-bold rounded-lg"
                        >
                          <RotateCcw className="w-3 h-3 mr-1" />
                          Retry
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {meta?.totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
            <span>
              Page {meta.page} of {meta.totalPages} ({meta.total} total)
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 rounded-lg text-xs"
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="h-8 rounded-lg text-xs"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
