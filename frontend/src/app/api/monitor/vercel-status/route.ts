import { NextRequest, NextResponse } from 'next/server';
import { getNormalizedBaseUrl } from '@/lib/api/axios';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const baseUrl = getNormalizedBaseUrl();
  const vercelMeta = {
    platform: process.env.VERCEL ? 'Vercel' : 'Next.js Local',
    vercelEnv: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
    vercelUrl: process.env.VERCEL_URL || req.headers.get('host') || null,
    vercelRegion:
      process.env.VERCEL_REGION ||
      req.headers.get('x-vercel-id')?.split('::')[0] ||
      'local',
    gitCommit: process.env.VERCEL_GIT_COMMIT_SHA
      ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)
      : null,
  };

  const startedAt = Date.now();
  let backendReachable = false;
  let backendLatencyMs: number | null = null;
  let backendError: string | null = null;
  let backendPing: any = null;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);
    const pingRes = await fetch(`${baseUrl}/api/monitor/ping`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    backendLatencyMs = Date.now() - startedAt;

    if (pingRes.ok) {
      backendReachable = true;
      backendPing = await pingRes.json().catch(() => null);

      // Push live Vercel heartbeat to Render backend
      await fetch(`${baseUrl}/api/monitor/ingest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(vercelMeta.vercelRegion
            ? { 'x-vercel-region': String(vercelMeta.vercelRegion) }
            : {}),
          ...(vercelMeta.vercelUrl
            ? { 'x-vercel-host': String(vercelMeta.vercelUrl) }
            : {}),
          ...(vercelMeta.vercelEnv
            ? { 'x-vercel-env': String(vercelMeta.vercelEnv) }
            : {}),
        },
        body: JSON.stringify({
          event: {
            type: 'HEARTBEAT',
            durationMs: backendLatencyMs,
            metadata: vercelMeta,
          },
        }),
      }).catch(() => null);
    } else {
      backendError = `Render backend returned HTTP ${pingRes.status}`;
    }
  } catch (err: any) {
    backendLatencyMs = Date.now() - startedAt;
    backendError =
      err?.name === 'AbortError'
        ? 'Timeout reaching Render backend (>7s)'
        : err?.message || 'Unable to reach Render backend';
  }

  return NextResponse.json({
    frontend: {
      status: 'UP',
      ...vercelMeta,
      checkedAt: new Date().toISOString(),
    },
    backend: {
      status: backendReachable ? 'UP' : 'DOWN',
      url: baseUrl,
      latencyMs: backendLatencyMs,
      error: backendError,
      ping: backendPing,
    },
  });
}
