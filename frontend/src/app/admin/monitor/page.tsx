import React from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import {
  getAdminMonitorOverview,
  getAdminMonitorLogs,
  getAdminMonitorIncidents,
} from '@/lib/api/admin';
import { AdminMonitorClient } from '@/components/admin/AdminMonitorClient';

export const dynamic = 'force-dynamic';

export default async function AdminMonitorPage() {
  const { user, token } = await getSession();

  if (!user || user.role !== 'ADMIN' || !token) {
    redirect('/admin/login');
  }

  const [overviewRes, logsRes, incidentsRes] = await Promise.all([
    getAdminMonitorOverview(token).catch(() => null),
    getAdminMonitorLogs({ page: 1, limit: 30 }, token).catch(() => null),
    getAdminMonitorIncidents({ page: 1, limit: 25 }, token).catch(() => null),
  ]);

  return (
    <AdminMonitorClient
      initialOverview={overviewRes?.data || null}
      initialLogs={logsRes?.data || []}
      initialLogsMeta={logsRes?.meta || { page: 1, totalPages: 1, total: 0 }}
      initialIncidents={incidentsRes?.data || []}
      initialIncidentsMeta={incidentsRes?.meta || { page: 1, totalPages: 1, total: 0 }}
      token={token}
    />
  );
}
