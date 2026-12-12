import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { getNormalizedBaseUrl } from '@/lib/api/axios';

function getVercelMeta(req: NextRequest) {
  return {
    platform: process.env.VERCEL ? 'Vercel' : 'Next.js Local',
    vercelEnv: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
    vercelUrl: process.env.VERCEL_URL || req.headers.get('host') || null,
    vercelRegion: process.env.VERCEL_REGION || req.headers.get('x-vercel-id')?.split('::')[0] || null,
    gitCommit: process.env.VERCEL_GIT_COMMIT_SHA
      ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)
      : null,
    country: req.headers.get('x-vercel-ip-country') || null,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawEvents = Array.isArray(body?.events)
      ? body.events
      : body?.event
        ? [body.event]
        : [];

    if (rawEvents.length === 0) {
      return NextResponse.json({ accepted: 0 }, { status: 202 });
    }

    const { user } = await getSession().catch(() => ({ user: null, token: null }));
    const vercelMeta = getVercelMeta(req);

    const enrichedEvents = rawEvents.slice(0, 25).map((evt: any) => ({
      ...evt,
      actorUserId: evt.actorUserId || user?.id || undefined,
      actorEmail: evt.actorEmail || user?.email || undefined,
      actorRole: evt.actorRole || user?.role || 'ANONYMOUS',
      metadata: {
        ...(evt.metadata || {}),
        ...vercelMeta,
      },
    }));

    const baseUrl = getNormalizedBaseUrl();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const upstream = await fetch(`${baseUrl}/api/monitor/ingest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': req.headers.get('x-forwarded-for') || '',
          'user-agent': req.headers.get('user-agent') || '',
          ...(vercelMeta.vercelRegion ? { 'x-vercel-region': String(vercelMeta.vercelRegion) } : {}),
          ...(vercelMeta.vercelUrl ? { 'x-vercel-host': String(vercelMeta.vercelUrl) } : {}),
          ...(vercelMeta.vercelEnv ? { 'x-vercel-env': String(vercelMeta.vercelEnv) } : {}),
        },
        body: JSON.stringify({ events: enrichedEvents }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!upstream.ok) {
        return NextResponse.json(
          { accepted: 0, backendReachable: false, status: upstream.status },
          { status: 202 },
        );
      }

      const data = await upstream.json().catch(() => ({ accepted: enrichedEvents.length }));
      return NextResponse.json({ ...data, backendReachable: true }, { status: 202 });
    } catch {
      clearTimeout(timeoutId);
      return NextResponse.json(
        { accepted: 0, backendReachable: false },
        { status: 202 },
      );
    }
  } catch {
    return NextResponse.json({ accepted: 0 }, { status: 202 });
  }
}
