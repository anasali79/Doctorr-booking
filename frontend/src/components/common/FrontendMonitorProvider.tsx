'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

const OUTAGE_START_KEY = 'careup_backend_outage_start';
const OUTAGE_REASON_KEY = 'careup_backend_outage_reason';
const PENDING_EVENTS_KEY = 'careup_monitor_pending_events';
const LAST_HEARTBEAT_KEY = 'careup_last_vercel_heartbeat';

interface QueuedMonitorEvent {
  type: 'HEARTBEAT' | 'CLIENT_ERROR' | 'API_FAILURE' | 'PAGE_VIEW' | 'USER_ACTION';
  action?: string;
  path?: string;
  message?: string;
  errorReason?: string;
  statusCode?: number;
  durationMs?: number;
  serviceName?: string;
  startedAt?: string;
  resolvedAt?: string;
  metadata?: Record<string, any>;
}

function readPendingEvents(): QueuedMonitorEvent[] {
  try {
    const raw = localStorage.getItem(PENDING_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function writePendingEvents(events: QueuedMonitorEvent[]) {
  try {
    if (events.length === 0) {
      localStorage.removeItem(PENDING_EVENTS_KEY);
    } else {
      localStorage.setItem(PENDING_EVENTS_KEY, JSON.stringify(events.slice(-20)));
    }
  } catch {
    // Ignore storage quota issues
  }
}

async function sendToIngest(events: QueuedMonitorEvent[]): Promise<boolean> {
  if (events.length === 0) return true;
  try {
    const res = await fetch('/api/monitor/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events }),
      keepalive: true,
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => ({}));
    return Boolean(data?.backendReachable);
  } catch {
    return false;
  }
}

export function FrontendMonitorProvider() {
  const pathname = usePathname();
  const lastTrackedPathRef = useRef<string | null>(null);
  const flushingRef = useRef(false);

  const enqueueAndFlush = async (event: QueuedMonitorEvent) => {
    const pending = readPendingEvents();
    pending.push(event);

    if (flushingRef.current) {
      writePendingEvents(pending);
      return;
    }

    flushingRef.current = true;
    try {
      const ok = await sendToIngest(pending);
      if (ok) {
        writePendingEvents([]);
        // If there was an active backend outage recorded in browser, report recovery duration
        const outageStart = localStorage.getItem(OUTAGE_START_KEY);
        if (outageStart) {
          const reason =
            localStorage.getItem(OUTAGE_REASON_KEY) ||
            'Render Backend unreachable from browser';
          localStorage.removeItem(OUTAGE_START_KEY);
          localStorage.removeItem(OUTAGE_REASON_KEY);
          await sendToIngest([
            {
              type: 'API_FAILURE',
              action: 'BACKEND_OUTAGE_RECOVERED',
              serviceName: 'BACKEND_API',
              startedAt: outageStart,
              resolvedAt: new Date().toISOString(),
              errorReason: reason,
              message: `Render backend connection recovered`,
            },
          ]);
        }
      } else {
        writePendingEvents(pending);
      }
    } finally {
      flushingRef.current = false;
    }
  };

  // 1. Track route navigation (skip noisy/repeated same path)
  useEffect(() => {
    if (!pathname || pathname === lastTrackedPathRef.current) return;
    lastTrackedPathRef.current = pathname;

    // Do not spam admin monitor polling views
    if (pathname.startsWith('/api/')) return;

    void enqueueAndFlush({
      type: 'PAGE_VIEW',
      action: 'FRONTEND_NAVIGATION',
      path: pathname,
      message: `Navigated to ${pathname}`,
    });
  }, [pathname]);

  // 2. Global JS Error, Unhandled Rejection & API Failure Listeners + Vercel Heartbeat
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      if (!event.message || event.message.includes('ResizeObserver')) return;
      void enqueueAndFlush({
        type: 'CLIENT_ERROR',
        action: 'UNCAUGHT_JS_ERROR',
        path: window.location.pathname,
        message: event.message,
        errorReason: `${event.message} (${event.filename || 'unknown'}:${event.lineno || 0})`,
        metadata: {
          lineno: event.lineno,
          colno: event.colno,
          filename: event.filename,
        },
      });
    };

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason =
        event.reason instanceof Error
          ? event.reason.message
          : typeof event.reason === 'string'
            ? event.reason
            : 'Unhandled promise rejection';
      if (!reason || reason.includes('AbortError')) return;

      void enqueueAndFlush({
        type: 'CLIENT_ERROR',
        action: 'UNHANDLED_PROMISE_REJECTION',
        path: window.location.pathname,
        message: reason,
        errorReason: reason,
      });
    };

    const onApiError = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail || String(detail.url || '').includes('/api/monitor')) return;

      const status = Number(detail.status || 0);
      const isNetworkOrServerDown = status === 0 || status >= 502;
      if (isNetworkOrServerDown && !localStorage.getItem(OUTAGE_START_KEY)) {
        localStorage.setItem(OUTAGE_START_KEY, new Date().toISOString());
        localStorage.setItem(
          OUTAGE_REASON_KEY,
          detail.message || `HTTP ${status || 'NETWORK_ERROR'} on ${detail.url}`,
        );
      }

      if (status === 0 || status >= 500) {
        void enqueueAndFlush({
          type: 'API_FAILURE',
          action: 'CLIENT_API_ERROR',
          path: detail.url || window.location.pathname,
          statusCode: status || undefined,
          serviceName: 'BACKEND_API',
          message: `Frontend API call failed: ${detail.url}`,
          errorReason: detail.message || `HTTP ${status || 'Network Error'}`,
        });
      }
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    window.addEventListener('careup:api-error', onApiError);

    const runVercelHeartbeat = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const lastRaw = sessionStorage.getItem(LAST_HEARTBEAT_KEY);
        if (lastRaw && Date.now() - Number(lastRaw) < 90_000) {
          return;
        }
        sessionStorage.setItem(LAST_HEARTBEAT_KEY, String(Date.now()));
        const res = await fetch('/api/monitor/vercel-status', { cache: 'no-store' });
        const data = await res.json().catch(() => null);
        if (data?.backend?.status === 'DOWN') {
          if (!localStorage.getItem(OUTAGE_START_KEY)) {
            localStorage.setItem(OUTAGE_START_KEY, new Date().toISOString());
            localStorage.setItem(
              OUTAGE_REASON_KEY,
              data.backend.error || 'Render backend failed health ping from Vercel',
            );
          }
        } else if (data?.backend?.status === 'UP') {
          const outageStart = localStorage.getItem(OUTAGE_START_KEY);
          if (outageStart) {
            const reason =
              localStorage.getItem(OUTAGE_REASON_KEY) ||
              'Render backend failed health ping from Vercel';
            localStorage.removeItem(OUTAGE_START_KEY);
            localStorage.removeItem(OUTAGE_REASON_KEY);
            await sendToIngest([
              {
                type: 'API_FAILURE',
                action: 'BACKEND_OUTAGE_RECOVERED',
                serviceName: 'BACKEND_API',
                startedAt: outageStart,
                resolvedAt: new Date().toISOString(),
                errorReason: reason,
                message: 'Render backend recovered after unreachable window',
              },
            ]);
          }
        }
      } catch {
        // Silent
      }
    };

    void runVercelHeartbeat();
    const interval = setInterval(runVercelHeartbeat, 120_000);

    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      window.removeEventListener('careup:api-error', onApiError);
      clearInterval(interval);
    };
  }, []);

  return null;
}
