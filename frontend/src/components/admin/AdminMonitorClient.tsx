'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { getSocket } from '@/lib/socket';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Activity,
  Server,
  Globe,
  Database,
  Radio,
  Bot,
  Mail,
  MessageSquare,
  Smartphone,
  CreditCard,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Search,
  Download,
  ShieldAlert,
  LogIn,
  Eye,
  Zap,
  ArrowLeftRight,
  Check,
  Terminal,
} from 'lucide-react';

interface AdminMonitorClientProps {
  initialOverview: any;
  initialLogs: any[];
  initialLogsMeta: any;
  initialIncidents: any[];
  initialIncidentsMeta: any;
  token: string;
}

const SERVICE_META: Record<
  string,
  { label: string; description: string; icon: React.ComponentType<{ className?: string }> }
> = {
  FRONTEND_VERCEL: {
    label: 'Vercel Frontend',
    description: 'Next.js 16 App Router & Edge Runtime',
    icon: Globe,
  },
  BACKEND_API: {
    label: 'Render Backend API',
    description: 'NestJS 11 REST & Auth Server',
    icon: Server,
  },
  DATABASE: {
    label: 'Neon PostgreSQL',
    description: 'Primary Relational Database',
    icon: Database,
  },
  WEBSOCKET: {
    label: 'Socket.IO Gateway',
    description: 'Real-Time Queue & Monitor Broadcasts',
    icon: Radio,
  },
  AI_ASSISTANT: {
    label: 'Google Gemini AI',
    description: 'CareUp Voice & Chat Orchestrator',
    icon: Bot,
  },
  EMAIL_SERVICE: {
    label: 'Brevo Email Service',
    description: 'Verification & Appointment Emails',
    icon: Mail,
  },
  WHATSAPP_SERVICE: {
    label: 'Vonage WhatsApp',
    description: 'Messages API Notifications',
    icon: MessageSquare,
  },
  SMS_SERVICE: {
    label: 'Vonage SMS',
    description: 'SMS Alerts & Queue Reminders',
    icon: Smartphone,
  },
  PAYMENT_GATEWAY: {
    label: 'Razorpay Payments',
    description: 'Checkout Orders & Auto-Refunds',
    icon: CreditCard,
  },
};

function formatTimeAgo(dateStr?: string | null): string {
  if (!dateStr) return 'Never';
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function formatDuration(totalSeconds?: number | null): string {
  if (totalSeconds === null || totalSeconds === undefined) return '—';
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  if (mins < 60) return `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) return `${hrs}h ${remMins}m`;
  const days = Math.floor(hrs / 24);
  return `${days}d ${hrs % 24}h`;
}

function formatDateTime(dateStr?: string | null): string {
  if (!dateStr) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date(dateStr));
  } catch {
    return dateStr;
  }
}

export function AdminMonitorClient({
  initialOverview,
  initialLogs,
  initialLogsMeta,
  initialIncidents,
  initialIncidentsMeta,
  token,
}: AdminMonitorClientProps) {
  const [activeTab, setActiveTab] = useState<'services' | 'incidents' | 'activity'>('services');
  const [overview, setOverview] = useState<any>(initialOverview);
  const [vercelBridge, setVercelBridge] = useState<any>(null);

  // Activity logs state
  const [logs, setLogs] = useState<any[]>(initialLogs || []);
  const [logsMeta, setLogsMeta] = useState<any>(initialLogsMeta || { page: 1, totalPages: 1, total: 0 });
  const [logSearch, setLogSearch] = useState('');
  const [logCategory, setLogCategory] = useState('ALL');
  const [logOutcome, setLogOutcome] = useState('ALL');
  const [logSource, setLogSource] = useState('ALL');
  const [logRole, setLogRole] = useState('ALL');
  const [logPage, setLogPage] = useState(1);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Incidents state
  const [incidents, setIncidents] = useState<any[]>(initialIncidents || []);
  const [incidentsMeta, setIncidentsMeta] = useState<any>(
    initialIncidentsMeta || { page: 1, totalPages: 1, total: 0 },
  );
  const [incStatus, setIncStatus] = useState('ALL');
  const [incService, setIncService] = useState('ALL');
  const [incPage, setIncPage] = useState(1);
  const [loadingIncidents, setLoadingIncidents] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  // Controls
  const [probing, setProbing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<any | null>(null);
  const [tickNow, setTickNow] = useState(Date.now());

  const logsFilterRef = useRef({ logPage, logCategory, logOutcome, logSource, logRole, logSearch });
  logsFilterRef.current = { logPage, logCategory, logOutcome, logSource, logRole, logSearch };

  // Live 1s ticker so ongoing outage durations tick in real time
  useEffect(() => {
    const t = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const fetchOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/monitor/overview', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json?.data) setOverview(json.data);
      }
    } catch {
      // Silent
    }
  }, []);

  const fetchVercelStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/monitor/vercel-status', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setVercelBridge(data);
      }
    } catch {
      // Silent
    }
  }, []);

  const fetchLogs = useCallback(async (overridePage?: number) => {
    setLoadingLogs(true);
    try {
      const f = logsFilterRef.current;
      const q = new URLSearchParams();
      q.set('page', String(overridePage ?? f.logPage));
      q.set('limit', '30');
      if (f.logCategory !== 'ALL') q.set('category', f.logCategory);
      if (f.logOutcome !== 'ALL') q.set('outcome', f.logOutcome);
      if (f.logSource !== 'ALL') q.set('source', f.logSource);
      if (f.logRole !== 'ALL') q.set('role', f.logRole);
      if (f.logSearch.trim()) q.set('search', f.logSearch.trim());

      const res = await fetch(`/api/admin/monitor/logs?${q.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setLogs(json?.data || []);
        setLogsMeta(json?.meta || { page: 1, totalPages: 1, total: 0 });
      }
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  const fetchIncidents = useCallback(
    async (overridePage?: number) => {
      setLoadingIncidents(true);
      try {
        const q = new URLSearchParams();
        q.set('page', String(overridePage ?? incPage));
        q.set('limit', '25');
        if (incStatus !== 'ALL') q.set('status', incStatus);
        if (incService !== 'ALL') q.set('serviceName', incService);

        const res = await fetch(`/api/admin/monitor/incidents?${q.toString()}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const json = await res.json();
          setIncidents(json?.data || []);
          setIncidentsMeta(json?.meta || { page: 1, totalPages: 1, total: 0 });
        }
      } finally {
        setLoadingIncidents(false);
      }
    },
    [incPage, incStatus, incService],
  );

  // Initial Vercel <-> Render bridge check
  useEffect(() => {
    void fetchVercelStatus().then(() => fetchOverview());
  }, [fetchVercelStatus, fetchOverview]);

  // Refetch logs when filters change
  useEffect(() => {
    void fetchLogs();
  }, [logPage, logCategory, logOutcome, logSource, logRole, fetchLogs]);

  // Refetch incidents when filters change
  useEffect(() => {
    void fetchIncidents();
  }, [incPage, incStatus, incService, fetchIncidents]);

  // Socket.IO live admin monitor stream
  useEffect(() => {
    if (!token) return;
    let socket: ReturnType<typeof getSocket> | null = null;
    try {
      socket = getSocket(token);
      if (!socket.connected) {
        socket.connect();
      }

      const joinMonitor = () => {
        setSocketConnected(true);
        socket?.emit('join_room', { room: 'admin:monitor' });
      };

      const onDisconnect = () => setSocketConnected(false);

      const onMonitorEvent = (evt: any) => {
        if (!evt) return;
        const f = logsFilterRef.current;
        const matchesFilter =
          f.logPage === 1 &&
          !f.logSearch.trim() &&
          (f.logCategory === 'ALL' || evt.category === f.logCategory) &&
          (f.logOutcome === 'ALL' || evt.outcome === f.logOutcome) &&
          (f.logSource === 'ALL' || evt.source === f.logSource) &&
          (f.logRole === 'ALL' || evt.actorRole === f.logRole);

        if (matchesFilter) {
          setLogs((prev) => {
            if (prev.some((x) => x.id === evt.id)) return prev;
            return [evt, ...prev].slice(0, 30);
          });
        }

        // Update KPI counters optimistically
        setOverview((prev: any) => {
          if (!prev?.summary) return prev;
          const isAuthLogin =
            evt.category === 'AUTH' && String(evt.action || '').includes('LOGIN');
          return {
            ...prev,
            summary: {
              ...prev.summary,
              totalEvents24h: (prev.summary.totalEvents24h || 0) + 1,
              loginSuccess24h:
                isAuthLogin && evt.outcome === 'SUCCESS'
                  ? (prev.summary.loginSuccess24h || 0) + 1
                  : prev.summary.loginSuccess24h,
              loginFailed24h:
                evt.category === 'AUTH' && evt.outcome !== 'SUCCESS'
                  ? (prev.summary.loginFailed24h || 0) + 1
                  : prev.summary.loginFailed24h,
              errorEvents24h:
                evt.outcome === 'ERROR' || evt.outcome === 'FAILED'
                  ? (prev.summary.errorEvents24h || 0) + 1
                  : prev.summary.errorEvents24h,
            },
          };
        });
      };

      const onServiceStatus = (payload: any) => {
        void fetchOverview();
        void fetchIncidents();
        if (payload?.status && payload.status !== 'UP') {
          toast.error(`Service Alert: ${payload.serviceName}`, {
            description: payload.incident?.reason || `Status changed to ${payload.status}`,
          });
        } else if (payload?.resolvedCount > 0) {
          toast.success(`Service Recovered: ${payload.serviceName}`, {
            description: 'Incident resolved automatically.',
          });
        }
      };

      socket.on('connect', joinMonitor);
      socket.on('disconnect', onDisconnect);
      socket.on('monitor.event', onMonitorEvent);
      socket.on('monitor.service_status', onServiceStatus);

      if (socket.connected) {
        joinMonitor();
      }

      return () => {
        socket?.off('connect', joinMonitor);
        socket?.off('disconnect', onDisconnect);
        socket?.off('monitor.event', onMonitorEvent);
        socket?.off('monitor.service_status', onServiceStatus);
      };
    } catch {
      return undefined;
    }
  }, [token, fetchOverview, fetchIncidents]);

  // Periodic polling backup every 15s when autoRefresh is enabled
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      void fetchOverview();
      if (activeTab === 'incidents') void fetchIncidents();
      if (activeTab === 'activity' && logPage === 1) void fetchLogs(1);
    }, 15_000);
    return () => clearInterval(interval);
  }, [autoRefresh, activeTab, logPage, fetchOverview, fetchIncidents, fetchLogs]);

  const handleRunProbe = async () => {
    try {
      setProbing(true);
      await fetchVercelStatus();
      const res = await fetch('/api/admin/monitor/probe', { method: 'POST' });
      if (!res.ok) throw new Error('Probe failed');
      await Promise.all([fetchOverview(), fetchIncidents()]);
      toast.success('Live Health Probe Completed', {
        description: 'Vercel Frontend, Render Backend, Neon DB, and all providers probed.',
      });
    } catch (err: any) {
      toast.error('Health probe failed', { description: err?.message });
    } finally {
      setProbing(false);
    }
  };

  const handleResolveIncident = async (incidentId: string) => {
    try {
      setResolvingId(incidentId);
      const res = await fetch(`/api/admin/monitor/incidents/${incidentId}/resolve`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: 'Resolved via Admin System Monitor' }),
      });
      if (!res.ok) throw new Error('Could not resolve incident');
      toast.success('Incident Marked Resolved');
      await Promise.all([fetchOverview(), fetchIncidents()]);
    } catch (err: any) {
      toast.error('Action failed', { description: err?.message });
    } finally {
      setResolvingId(null);
    }
  };

  const handleExportCsv = () => {
    if (logs.length === 0) {
      toast.info('No logs to export');
      return;
    }
    const headers = [
      'Timestamp',
      'Source',
      'Category',
      'Action',
      'Actor Email',
      'Actor Role',
      'Method',
      'Path',
      'Status',
      'Outcome',
      'Latency (ms)',
      'IP Address',
      'Message',
      'Error Reason',
    ];
    const escapeCsv = (val: any) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = logs.map((l) =>
      [
        l.createdAt,
        l.source,
        l.category,
        l.action,
        l.actorEmail,
        l.actorRole,
        l.method,
        l.path,
        l.statusCode,
        l.outcome,
        l.durationMs,
        l.ipAddress,
        l.message,
        l.errorReason,
      ]
        .map(escapeCsv)
        .join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `careup-activity-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'UP':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            OPERATIONAL
          </span>
        );
      case 'DEGRADED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            DEGRADED
          </span>
        );
      case 'DOWN':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-300">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping" />
            DOWN
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
            SANDBOX / UNSET
          </span>
        );
    }
  };

  const getOutcomeBadge = (outcome: string, statusCode?: number | null) => {
    const codeLabel = statusCode ? ` ${statusCode}` : '';
    switch (outcome) {
      case 'SUCCESS':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" />
            OK{codeLabel}
          </span>
        );
      case 'WARNING':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <AlertTriangle className="w-3 h-3" />
            WARN{codeLabel}
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-orange-50 text-orange-800 border border-orange-200">
            <ShieldAlert className="w-3 h-3" />
            FAIL{codeLabel}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
            <XCircle className="w-3 h-3" />
            ERR{codeLabel}
          </span>
        );
    }
  };

  const summary = overview?.summary || {};
  const services: any[] = overview?.services || [];
  const openIncidents: any[] = overview?.openIncidents || [];
  const hourlyTimeline: any[] = overview?.hourlyTimeline || [];
  const runtime = overview?.runtime || {};

  const frontendSvc = services.find((s) => s.serviceName === 'FRONTEND_VERCEL');
  const backendSvc = services.find((s) => s.serviceName === 'BACKEND_API');
  const dbSvc = services.find((s) => s.serviceName === 'DATABASE');

  const maxHourlyTotal = Math.max(
    1,
    ...hourlyTimeline.map((b: any) => Number(b.total || 0)),
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-[#0066cc] border border-blue-100">
              <Activity className="w-3.5 h-3.5" />
              <span>Full-Stack Observability & Audit</span>
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                socketConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  socketConnected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              {socketConnected ? 'Live Stream Connected' : 'Polling Mode'}
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            System Health, Outage & Activity Monitor
          </h1>
          <p className="text-sm text-slate-500">
            Real-time telemetry across Vercel Frontend, Render Backend, Neon DB, logins, errors, and service downtime history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`rounded-xl text-xs font-bold h-10 ${
              autoRefresh
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            <Zap className="w-3.5 h-3.5 mr-1.5" />
            {autoRefresh ? 'Auto-Refresh: ON' : 'Auto-Refresh: PAUSED'}
          </Button>

          <Button
            type="button"
            onClick={handleRunProbe}
            disabled={probing}
            className="bg-[#0066cc] hover:bg-[#0052a3] text-white font-bold text-xs rounded-xl h-10 px-4 shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${probing ? 'animate-spin' : ''}`} />
            {probing ? 'Probing Services...' : 'Run Live Health Probe'}
          </Button>
        </div>
      </div>

      {/* Active Outage Alert Strip (if any OPEN incidents) */}
      {openIncidents.length > 0 && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-black text-rose-900">
                {openIncidents.length} Active Service Incident{openIncidents.length > 1 ? 's' : ''} Detected
              </p>
              <p className="text-xs text-rose-700 mt-0.5">
                {openIncidents
                  .map(
                    (i) =>
                      `${SERVICE_META[i.serviceName]?.label || i.serviceName}: ${i.reason} (${formatDuration(
                        Math.max(
                          1,
                          Math.round((tickNow - new Date(i.startedAt).getTime()) / 1000),
                        ),
                      )})`,
                  )
                  .join(' • ')}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setActiveTab('incidents')}
            className="border-rose-300 bg-white text-rose-800 hover:bg-rose-100 font-bold text-xs rounded-xl shrink-0"
          >
            Inspect Outages
          </Button>
        </div>
      )}

      {/* Vercel <-> Render <-> Neon Live Topology Bar */}
      <Card className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-[#0066cc]" />
            <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">
              Vercel ↔ Render ↔ Neon Live Connection Topology
            </h2>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            Backend Uptime: {formatDuration(summary.backendUptimeSeconds)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          {/* Vercel Frontend Node */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-slate-800" />
                <span className="text-xs font-extrabold text-slate-900">
                  {vercelBridge?.frontend?.platform || frontendSvc?.meta?.platform || 'Vercel Frontend'}
                </span>
              </div>
              {getStatusBadge(vercelBridge?.frontend?.status || frontendSvc?.status || 'UP')}
            </div>
            <div className="text-xs text-slate-600 space-y-0.5">
              <p className="truncate font-mono text-[11px]">
                Host: {vercelBridge?.frontend?.vercelUrl || frontendSvc?.meta?.vercelUrl || 'Browser Session'}
              </p>
              <p className="text-[11px] text-slate-500">
                Region: <strong className="text-slate-700">{vercelBridge?.frontend?.vercelRegion || frontendSvc?.meta?.vercelRegion || 'local'}</strong>
                {' • '}
                Env: <strong className="text-slate-700">{vercelBridge?.frontend?.vercelEnv || frontendSvc?.meta?.vercelEnv || 'production'}</strong>
              </p>
            </div>
          </div>

          {/* Render Backend Node */}
          <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-[#0066cc]" />
                <span className="text-xs font-extrabold text-slate-900">
                  {runtime.platform || 'Render'} Backend API
                </span>
              </div>
              {getStatusBadge(backendSvc?.status || 'UP')}
            </div>
            <div className="text-xs text-slate-600 space-y-0.5">
              <p className="truncate font-mono text-[11px]">
                Service: {runtime.serviceName || 'careup-backend'}
                {vercelBridge?.backend?.latencyMs != null
                  ? ` (${vercelBridge.backend.latencyMs}ms bridge ping)`
                  : ''}
              </p>
              <p className="text-[11px] text-slate-500">
                Node: <strong className="text-slate-700">{runtime.nodeVersion || '—'}</strong>
                {' • '}
                Mem: <strong className="text-slate-700">{runtime.memoryRssMb || 0} MB RSS</strong>
              </p>
            </div>
          </div>

          {/* Neon Database Node */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-indigo-600" />
                <span className="text-xs font-extrabold text-slate-900">
                  PostgreSQL (Neon)
                </span>
              </div>
              {getStatusBadge(dbSvc?.status || 'UP')}
            </div>
            <div className="text-xs text-slate-600 space-y-0.5">
              <p className="font-mono text-[11px]">
                Query Latency: {dbSvc?.latencyMs != null ? `${dbSvc.latencyMs}ms` : '—'}
              </p>
              <p className="text-[11px] text-slate-500">
                Last Probe: <strong className="text-slate-700">{formatTimeAgo(dbSvc?.lastCheckedAt)}</strong>
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>System Health</span>
            <Activity className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-black text-slate-900 mt-2">
            {summary.healthScore ?? 100}%
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {summary.servicesUp ?? 0}/{summary.configuredServices ?? 0} active services UP
          </p>
        </Card>

        <Card className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>24h Events</span>
            <Terminal className="w-4 h-4 text-[#0066cc]" />
          </div>
          <p className="text-3xl font-black text-slate-900 mt-2">
            {summary.totalEvents24h ?? 0}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Avg API latency: <strong>{summary.avgLatencyMs ?? 0}ms</strong>
          </p>
        </Card>

        <Card className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>24h Logins</span>
            <LogIn className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-3xl font-black text-slate-900 mt-2">
            {summary.loginSuccess24h ?? 0}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Failed / Blocked:{' '}
            <strong className={summary.loginFailed24h > 0 ? 'text-amber-700' : ''}>
              {summary.loginFailed24h ?? 0}
            </strong>
          </p>
        </Card>

        <Card className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>24h Failures & Errors</span>
            <XCircle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-3xl font-black text-slate-900 mt-2">
            {summary.errorEvents24h ?? 0}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Browser JS Errors: <strong>{summary.clientErrors24h ?? 0}</strong>
          </p>
        </Card>

        <Card
          className={`rounded-2xl border p-5 shadow-xs ${
            (summary.activeIncidents ?? 0) > 0
              ? 'border-rose-300 bg-rose-50/50'
              : 'border-emerald-200 bg-emerald-50/30'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600">
            <span>Active Outages</span>
            <ShieldAlert
              className={`w-4 h-4 ${
                (summary.activeIncidents ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            />
          </div>
          <p className="text-3xl font-black text-slate-900 mt-2">
            {summary.activeIncidents ?? 0}
          </p>
          <p className="text-xs text-slate-600 mt-1">
            {(summary.activeIncidents ?? 0) > 0 ? 'Immediate review needed' : 'All systems nominal'}
          </p>
        </Card>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('services')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'services'
              ? 'bg-[#0066cc] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Server className="w-3.5 h-3.5" />
          <span>Services & Infrastructure ({services.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('incidents')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'incidents'
              ? 'bg-[#0066cc] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Service Failures & Downtime ({incidentsMeta?.total ?? incidents.length})</span>
          {openIncidents.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">
              {openIncidents.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('activity')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'activity'
              ? 'bg-[#0066cc] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Full App Activity & Login Audit ({logsMeta?.total ?? logs.length})</span>
        </button>
      </div>

      {/* TAB 1: SERVICES MATRIX & HOURLY CHART */}
      {activeTab === 'services' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {services.map((svc) => {
              const meta = SERVICE_META[svc.serviceName] || {
                label: svc.serviceName,
                description: 'Platform Service',
                icon: Server,
              };
              const Icon = meta.icon;
              return (
                <Card
                  key={svc.serviceName}
                  className={`rounded-2xl border p-5 bg-white shadow-xs space-y-3 ${
                    svc.status === 'DOWN'
                      ? 'border-rose-300 ring-1 ring-rose-200'
                      : svc.status === 'DEGRADED'
                        ? 'border-amber-300'
                        : 'border-slate-200/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">
                          {meta.label}
                        </h3>
                        <p className="text-[11px] text-slate-500">{meta.description}</p>
                      </div>
                    </div>
                    {getStatusBadge(svc.status)}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                    <div className="rounded-xl bg-slate-50 px-3 py-2">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                        Latency
                      </span>
                      <span className="font-bold text-slate-800">
                        {svc.latencyMs !== null && svc.latencyMs !== undefined
                          ? `${svc.latencyMs}ms`
                          : '—'}
                      </span>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                        Last Checked
                      </span>
                      <span className="font-bold text-slate-800">
                        {formatTimeAgo(svc.lastCheckedAt)}
                      </span>
                    </div>
                  </div>

                  {svc.lastFailureReason && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-800">
                      <span className="font-bold">Failure Reason:</span> {svc.lastFailureReason}
                    </div>
                  )}

                  {svc.meta && Object.keys(svc.meta).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {Object.entries(svc.meta)
                        .slice(0, 4)
                        .map(([k, v]) => (
                          <span
                            key={k}
                            className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-[10px] font-medium text-slate-600"
                          >
                            {k}: {String(v)}
                          </span>
                        ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          {/* 24-Hour Event Volume Chart */}
          <Card className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  24-Hour Event & Error Distribution
                </h3>
                <p className="text-xs text-slate-500">
                  Hourly breakdown of tracked requests/logins (blue) vs failures/errors (red).
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-bold">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#0066cc]" /> Total Events
                </span>
                <span className="flex items-center gap-1.5 text-rose-600">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" /> Failures/Errors
                </span>
              </div>
            </div>

            {hourlyTimeline.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No hourly event buckets recorded in the last 24 hours yet.
              </div>
            ) : (
              <div className="flex items-end gap-1.5 h-36 pt-4 overflow-x-auto">
                {hourlyTimeline.map((b: any, idx: number) => {
                  const total = Number(b.total || 0);
                  const failures = Number(b.failures || 0);
                  const heightPct = Math.max(8, Math.round((total / maxHourlyTotal) * 100));
                  const failPct = total > 0 ? Math.round((failures / total) * 100) : 0;
                  const hourLabel = new Date(b.bucket).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  });
                  return (
                    <div
                      key={idx}
                      title={`${hourLabel}: ${total} events, ${failures} failures`}
                      className="flex-1 min-w-[22px] flex flex-col items-center gap-1.5 h-full justify-end"
                    >
                      <div
                        className="w-full max-w-[28px] rounded-t-md bg-blue-500/85 relative overflow-hidden transition-all"
                        style={{ height: `${heightPct}%` }}
                      >
                        {failures > 0 && (
                          <div
                            className="absolute bottom-0 left-0 right-0 bg-rose-500"
                            style={{ height: `${Math.max(15, failPct)}%` }}
                          />
                        )}
                      </div>
                      <span className="text-[9px] font-mono text-slate-400">{hourLabel}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: SERVICE FAILURES & DOWNTIME TIMELINE */}
      {activeTab === 'incidents' && (
        <Card className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900">
                Service Outages, Downtime Duration & Root Causes
              </h2>
              <p className="text-xs text-slate-500">
                Exact failure start time, recovery time, total downtime duration, and failure reason for every service.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={incStatus}
                onChange={(e) => {
                  setIncStatus(e.target.value);
                  setIncPage(1);
                }}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
              >
                <option value="ALL">All Statuses</option>
                <option value="OPEN">Ongoing (OPEN)</option>
                <option value="RESOLVED">Resolved</option>
              </select>

              <select
                value={incService}
                onChange={(e) => {
                  setIncService(e.target.value);
                  setIncPage(1);
                }}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"
              >
                <option value="ALL">All Services</option>
                {Object.entries(SERVICE_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingIncidents ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Loading service incident history...
            </div>
          ) : incidents.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-slate-800">No Service Outages Found</p>
              <p className="text-xs text-slate-500">
                All services have operated cleanly for the selected filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 pr-4">Service</th>
                    <th className="py-3 pr-4">State</th>
                    <th className="py-3 pr-4">Started At</th>
                    <th className="py-3 pr-4">Recovered At</th>
                    <th className="py-3 pr-4">Downtime</th>
                    <th className="py-3 pr-4">Failure Reason & Root Cause</th>
                    <th className="py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {incidents.map((inc) => {
                    const liveDurationSec =
                      inc.status === 'OPEN'
                        ? Math.max(
                            1,
                            Math.round((tickNow - new Date(inc.startedAt).getTime()) / 1000),
                          )
                        : inc.durationSeconds;

                    return (
                      <tr key={inc.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 pr-4 whitespace-nowrap">
                          <p className="font-bold text-slate-900">
                            {SERVICE_META[inc.serviceName]?.label || inc.serviceName}
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            {inc.source} • {inc.failureCount} hit{inc.failureCount > 1 ? 's' : ''}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4 whitespace-nowrap">
                          {inc.status === 'OPEN' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping" />
                              ONGOING ({inc.severity})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              RESOLVED
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                          {formatDateTime(inc.startedAt)}
                        </td>
                        <td className="py-3.5 pr-4 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                          {inc.resolvedAt ? formatDateTime(inc.resolvedAt) : 'Still failing...'}
                        </td>
                        <td className="py-3.5 pr-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 font-extrabold px-2 py-0.5 rounded-md ${
                              inc.status === 'OPEN'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            {formatDuration(liveDurationSec)}
                          </span>
                        </td>
                        <td className="py-3.5 pr-4 max-w-md">
                          <p className="text-slate-800 font-medium break-words">{inc.reason}</p>
                          {inc.errorCode && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-600">
                              Code: {inc.errorCode}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap">
                          {inc.status === 'OPEN' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={resolvingId === inc.id}
                              onClick={() => handleResolveIncident(inc.id)}
                              className="h-7 text-[11px] font-bold border-emerald-300 text-emerald-700 hover:bg-emerald-50 rounded-lg"
                            >
                              <Check className="w-3 h-3 mr-1" />
                              {resolvingId === inc.id ? 'Resolving...' : 'Mark Resolved'}
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setSelectedEvent(inc)}
                              className="h-7 text-[11px] font-semibold text-slate-600"
                            >
                              <Eye className="w-3 h-3 mr-1" /> Details
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {incidentsMeta?.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
              <span>
                Page {incidentsMeta.page} of {incidentsMeta.totalPages} ({incidentsMeta.total} incidents)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={incPage <= 1}
                  onClick={() => setIncPage((p) => Math.max(1, p - 1))}
                  className="h-8 rounded-lg text-xs"
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={incPage >= incidentsMeta.totalPages}
                  onClick={() => setIncPage((p) => p + 1)}
                  className="h-8 rounded-lg text-xs"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* TAB 3: FULL WEB APP ACTIVITY & LOGIN AUDIT FEED */}
      {activeTab === 'activity' && (
        <Card className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900">
                Full App Activity, Logins & Error Stream
              </h2>
              <p className="text-xs text-slate-500">
                Tracks who did what, where (Vercel / Render), when, IP address, status code, and failure causes.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleExportCsv}
                className="h-9 rounded-xl text-xs font-bold border-slate-200"
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Export CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => fetchLogs(1)}
                className="h-9 rounded-xl text-xs font-bold border-slate-200"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingLogs ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            </div>
          </div>

          {/* Search & Multi-Filters */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setLogPage(1);
              void fetchLogs(1);
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5"
          >
            <div className="lg:col-span-2 relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search email, IP, path, error..."
                className="pl-8 h-9 rounded-xl text-xs"
              />
            </div>

            <select
              value={logCategory}
              onChange={(e) => {
                setLogCategory(e.target.value);
                setLogPage(1);
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Categories</option>
              <option value="AUTH">Auth & Logins</option>
              <option value="APPOINTMENT">Appointments</option>
              <option value="PAYMENT">Payments</option>
              <option value="AI">AI Assistant</option>
              <option value="CLIENT_ERROR">Browser Errors</option>
              <option value="PAGE_VIEW">Page Navigations</option>
              <option value="ADMIN">Admin Actions</option>
              <option value="SYSTEM">System Events</option>
              <option value="API">Other API</option>
            </select>

            <select
              value={logOutcome}
              onChange={(e) => {
                setLogOutcome(e.target.value);
                setLogPage(1);
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Outcomes</option>
              <option value="SUCCESS">Success Only</option>
              <option value="FAILED">Failed (4xx)</option>
              <option value="ERROR">Errors (5xx / Crash)</option>
              <option value="WARNING">Warnings</option>
            </select>

            <select
              value={logSource}
              onChange={(e) => {
                setLogSource(e.target.value);
                setLogPage(1);
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">Vercel + Render</option>
              <option value="BACKEND_RENDER">Render Backend</option>
              <option value="FRONTEND_VERCEL">Vercel Frontend</option>
            </select>

            <select
              value={logRole}
              onChange={(e) => {
                setLogRole(e.target.value);
                setLogPage(1);
              }}
              className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700"
            >
              <option value="ALL">All Roles</option>
              <option value="PATIENT">Patient</option>
              <option value="DOCTOR">Doctor</option>
              <option value="RECEPTIONIST">Receptionist</option>
              <option value="ADMIN">Admin</option>
              <option value="ANONYMOUS">Guest / Anonymous</option>
              <option value="SYSTEM">System</option>
            </select>
          </form>

          {/* Activity Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 pr-3">When</th>
                  <th className="py-3 pr-3">Actor (Who)</th>
                  <th className="py-3 pr-3">Source</th>
                  <th className="py-3 pr-3">Action & Where</th>
                  <th className="py-3 pr-3">Outcome</th>
                  <th className="py-3 pr-3">Latency</th>
                  <th className="py-3 pr-3">Summary / Failure Cause</th>
                  <th className="py-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No matching activity logs found.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedEvent(log)}
                      className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 pr-3 whitespace-nowrap font-mono text-[11px] text-slate-600">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <p className="font-bold text-slate-900 truncate max-w-[170px]">
                          {log.actorEmail || log.actorRole || 'Guest'}
                        </p>
                        <p className="text-[10px] text-slate-400 font-semibold">
                          {log.actorRole || 'ANONYMOUS'}
                          {log.ipAddress ? ` • ${log.ipAddress}` : ''}
                        </p>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                            log.source === 'FRONTEND_VERCEL'
                              ? 'bg-slate-900 text-white border-slate-800'
                              : 'bg-blue-50 text-[#0066cc] border-blue-200'
                          }`}
                        >
                          {log.source === 'FRONTEND_VERCEL' ? 'Vercel' : 'Render'}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-bold text-slate-800 text-[11px]">{log.action}</p>
                        {log.path && (
                          <p className="font-mono text-[10px] text-slate-500 truncate max-w-[220px]">
                            {log.method ? `${log.method} ` : ''}
                            {log.path}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        {getOutcomeBadge(log.outcome, log.statusCode)}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap font-mono text-[11px] text-slate-600">
                        {log.durationMs != null ? `${log.durationMs}ms` : '—'}
                      </td>
                      <td className="py-3 pr-3 max-w-xs">
                        <p className="text-slate-700 truncate">{log.message || '—'}</p>
                        {log.errorReason && (
                          <p className="text-[11px] text-rose-700 font-semibold truncate">
                            Cause: {log.errorReason}
                          </p>
                        )}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-[11px] font-semibold text-[#0066cc]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {logsMeta?.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
              <span>
                Page {logsMeta.page} of {logsMeta.totalPages} ({logsMeta.total} total events)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={logPage <= 1}
                  onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                  className="h-8 rounded-lg text-xs"
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={logPage >= logsMeta.totalPages}
                  onClick={() => setLogPage((p) => p + 1)}
                  className="h-8 rounded-lg text-xs"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Event / Incident Inspector Modal */}
      <Dialog open={Boolean(selectedEvent)} onOpenChange={(open) => !open && setSelectedEvent(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-slate-900">
              {selectedEvent?.action || selectedEvent?.serviceName || 'Event Inspector'}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Full telemetry & forensic payload captured by CareUp Monitoring
            </DialogDescription>
          </DialogHeader>

          {selectedEvent && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 p-3">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Timestamp
                  </span>
                  <span className="font-mono text-slate-800">
                    {formatDateTime(selectedEvent.createdAt || selectedEvent.startedAt)}
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Actor / IP
                  </span>
                  <span className="font-semibold text-slate-800">
                    {selectedEvent.actorEmail || selectedEvent.actorRole || 'System'}
                    {selectedEvent.ipAddress ? ` (${selectedEvent.ipAddress})` : ''}
                  </span>
                </div>
              </div>

              {(selectedEvent.errorReason || selectedEvent.reason) && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-rose-900">
                  <span className="text-[10px] font-extrabold uppercase block mb-1">
                    Failure Cause / Reason
                  </span>
                  <p className="font-medium break-words">
                    {selectedEvent.errorReason || selectedEvent.reason}
                  </p>
                </div>
              )}

              {selectedEvent.userAgent && (
                <div className="rounded-xl bg-slate-50 p-3">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                    User-Agent
                  </span>
                  <p className="font-mono text-[11px] text-slate-700 break-all">
                    {selectedEvent.userAgent}
                  </p>
                </div>
              )}

              <div className="rounded-xl bg-slate-900 text-slate-100 p-4 overflow-x-auto">
                <span className="text-[10px] font-bold text-slate-400 uppercase block mb-2">
                  Raw Sanitized Payload
                </span>
                <pre className="text-[11px] font-mono whitespace-pre-wrap break-words">
                  {JSON.stringify(selectedEvent, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
