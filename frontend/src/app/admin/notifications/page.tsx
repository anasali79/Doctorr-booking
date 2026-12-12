import React from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { apiFetch } from '@/lib/api/client';
import { AdminNotificationsClient } from '@/components/admin/AdminNotificationsClient';

export const dynamic = 'force-dynamic';

export default async function AdminNotificationsPage() {
  const { user, token } = await getSession();

  if (!user || user.role !== 'ADMIN' || !token) {
    redirect('/admin/login');
  }

  const [statsRes, logsRes] = await Promise.all([
    apiFetch<any>('/api/notifications/admin/stats', { token }).catch(() => null),
    apiFetch<any>('/api/notifications/admin/logs?page=1&limit=20', { token }).catch(
      () => null,
    ),
  ]);

  return (
    <AdminNotificationsClient
      initialStats={statsRes?.data || {}}
      initialLogs={logsRes?.data || []}
      initialMeta={logsRes?.meta || { page: 1, totalPages: 1, total: 0 }}
    />
  );
}
