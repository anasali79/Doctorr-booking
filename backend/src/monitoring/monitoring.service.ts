import {
  Injectable,
  Logger,
  OnModuleInit,
  Optional,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource, Repository } from 'typeorm';
import {
  SystemActivityLog,
  MonitoringCategory,
  MonitoringOutcome,
  MonitoringSource,
} from './entities/system-activity-log.entity';
import {
  ServiceIncident,
  MonitoredServiceName,
  IncidentSeverity,
} from './entities/service-incident.entity';
import {
  ServiceHeartbeat,
  ServiceHealthStatus,
} from './entities/service-heartbeat.entity';
import { AppointmentGateway } from '../sockets/appointment.gateway';

export interface RecordActivityInput {
  source?: MonitoringSource;
  category?: MonitoringCategory;
  action: string;
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  method?: string | null;
  path?: string | null;
  statusCode?: number | null;
  outcome?: MonitoringOutcome;
  durationMs?: number | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  environment?: string | null;
  serviceName?: MonitoredServiceName | string | null;
  message?: string | null;
  errorReason?: string | null;
  metadata?: Record<string, any> | null;
}

export interface ReportFailureOptions {
  errorCode?: string | null;
  severity?: IncidentSeverity;
  source?: string;
  details?: Record<string, any> | null;
}

export interface FrontendTelemetryEvent {
  type: 'HEARTBEAT' | 'CLIENT_ERROR' | 'API_FAILURE' | 'PAGE_VIEW' | 'USER_ACTION';
  action?: string;
  path?: string;
  message?: string;
  errorReason?: string;
  statusCode?: number;
  durationMs?: number;
  serviceName?: MonitoredServiceName;
  actorUserId?: string;
  actorEmail?: string;
  actorRole?: string;
  startedAt?: string;
  resolvedAt?: string;
  metadata?: Record<string, any>;
}

const SENSITIVE_KEYS = new Set([
  'password',
  'newpassword',
  'currentpassword',
  'confirmpassword',
  'token',
  'jwt',
  'admin_token',
  'access_token',
  'refresh_token',
  'authorization',
  'secret',
  'apikey',
  'api_key',
  'signature',
  'razorpay_signature',
]);

const ALL_SERVICES: MonitoredServiceName[] = [
  'FRONTEND_VERCEL',
  'BACKEND_API',
  'DATABASE',
  'WEBSOCKET',
  'AI_ASSISTANT',
  'EMAIL_SERVICE',
  'WHATSAPP_SERVICE',
  'SMS_SERVICE',
  'PAYMENT_GATEWAY',
];

@Injectable()
export class MonitoringService implements OnModuleInit {
  private readonly logger = new Logger(MonitoringService.name);
  private readonly startupTime = new Date();
  private readonly environment: string;

  constructor(
    @InjectRepository(SystemActivityLog)
    private readonly activityRepo: Repository<SystemActivityLog>,

    @InjectRepository(ServiceIncident)
    private readonly incidentRepo: Repository<ServiceIncident>,

    @InjectRepository(ServiceHeartbeat)
    private readonly heartbeatRepo: Repository<ServiceHeartbeat>,

    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,

    @Optional()
    private readonly appointmentGateway?: AppointmentGateway,
  ) {
    this.environment =
      this.configService.get<string>('NODE_ENV') || 'development';
  }

  async onModuleInit(): Promise<void> {
    // Non-blocking startup initialization so boot speed is never delayed
    setImmediate(() => {
      this.handleBackendStartup().catch((err) => {
        this.logger.warn(`Monitoring startup probe warning: ${err?.message}`);
      });
    });
  }

  /**
   * Sanitizes arbitrary objects to strip passwords, tokens, and secrets.
   */
  sanitizeMetadata(
    input: Record<string, any> | null | undefined,
    depth = 0,
  ): Record<string, any> | null {
    if (!input || typeof input !== 'object') return null;
    if (depth > 3) return { truncated: true };

    const clean: Record<string, any> = {};
    for (const [key, value] of Object.entries(input)) {
      const normalizedKey = key.toLowerCase();
      if (SENSITIVE_KEYS.has(normalizedKey)) {
        clean[key] = '[REDACTED]';
        continue;
      }
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        clean[key] = this.sanitizeMetadata(value, depth + 1);
      } else if (Array.isArray(value)) {
        clean[key] = value.slice(0, 15).map((item) =>
          item && typeof item === 'object'
            ? this.sanitizeMetadata(item, depth + 1)
            : item,
        );
      } else if (typeof value === 'string' && value.length > 1200) {
        clean[key] = `${value.slice(0, 1200)}...`;
      } else {
        clean[key] = value;
      }
    }
    return clean;
  }

  /**
   * Records an activity or audit log entry without ever throwing to the caller.
   */
  async recordActivity(input: RecordActivityInput): Promise<SystemActivityLog | null> {
    try {
      const log = this.activityRepo.create({
        source: input.source || 'BACKEND_RENDER',
        category: input.category || 'API',
        action: input.action.slice(0, 120),
        actorUserId: input.actorUserId || null,
        actorEmail: input.actorEmail ? input.actorEmail.slice(0, 255) : null,
        actorRole: input.actorRole || null,
        method: input.method || null,
        path: input.path ? input.path.slice(0, 500) : null,
        statusCode: input.statusCode ?? null,
        outcome: input.outcome || 'SUCCESS',
        durationMs: input.durationMs ?? null,
        ipAddress: input.ipAddress ? input.ipAddress.slice(0, 128) : null,
        userAgent: input.userAgent ? input.userAgent.slice(0, 500) : null,
        environment: input.environment || this.environment,
        serviceName: input.serviceName || null,
        message: input.message || null,
        errorReason: input.errorReason || null,
        metadata: this.sanitizeMetadata(input.metadata),
      });

      const saved = await this.activityRepo.save(log);
      this.appointmentGateway?.emitMonitorEvent(saved);
      return saved;
    } catch (err: any) {
      this.logger.warn(`Failed to persist activity log (${input.action}): ${err?.message}`);
      return null;
    }
  }

  /**
   * Opens or updates an active service outage/degradation incident and updates heartbeat.
   */
  async reportServiceFailure(
    serviceName: MonitoredServiceName,
    reason: string,
    options: ReportFailureOptions = {},
  ): Promise<ServiceIncident | null> {
    const now = new Date();
    const severity: IncidentSeverity = options.severity || 'DEGRADED';
    const cleanReason = (reason || 'Unknown service error').slice(0, 2000);

    try {
      let incident = await this.incidentRepo.findOne({
        where: { serviceName, status: 'OPEN' },
        order: { startedAt: 'DESC' },
      });

      const isNewIncident = !incident;
      if (incident) {
        incident.failureCount += 1;
        incident.lastErrorAt = now;
        incident.reason = cleanReason;
        if (options.errorCode) incident.errorCode = options.errorCode.slice(0, 100);
        if (severity === 'CRITICAL') incident.severity = 'CRITICAL';
        incident.durationSeconds = Math.max(
          1,
          Math.round((now.getTime() - incident.startedAt.getTime()) / 1000),
        );
        incident.details = this.sanitizeMetadata({
          ...(incident.details || {}),
          ...(options.details || {}),
          lastOccurrenceAt: now.toISOString(),
        });
        incident = await this.incidentRepo.save(incident);
      } else {
        incident = await this.incidentRepo.save(
          this.incidentRepo.create({
            serviceName,
            status: 'OPEN',
            severity,
            reason: cleanReason,
            errorCode: options.errorCode ? options.errorCode.slice(0, 100) : null,
            source: options.source || 'RUNTIME_ERROR',
            startedAt: now,
            resolvedAt: null,
            durationSeconds: 0,
            failureCount: 1,
            lastErrorAt: now,
            details: this.sanitizeMetadata(options.details),
          }),
        );
      }

      const heartbeatStatus: ServiceHealthStatus =
        severity === 'CRITICAL' ? 'DOWN' : 'DEGRADED';
      await this.upsertHeartbeat(serviceName, heartbeatStatus, {
        lastFailureAt: now,
        lastFailureReason: cleanReason,
        meta: options.details || undefined,
      });

      if (isNewIncident) {
        await this.recordActivity({
          source: 'BACKEND_RENDER',
          category: 'SYSTEM',
          action: 'SERVICE_INCIDENT_OPENED',
          outcome: severity === 'CRITICAL' ? 'ERROR' : 'FAILED',
          serviceName,
          message: `Service ${serviceName} failed: ${cleanReason}`,
          errorReason: cleanReason,
          metadata: {
            incidentId: incident.id,
            errorCode: options.errorCode,
            severity,
          },
        });
      }

      this.appointmentGateway?.emitMonitorServiceStatus({
        serviceName,
        status: heartbeatStatus,
        incident,
      });

      return incident;
    } catch (err: any) {
      this.logger.warn(`Failed to record service failure for ${serviceName}: ${err?.message}`);
      return null;
    }
  }

  /**
   * Resolves any OPEN incident for the given service, recording exact downtime duration.
   */
  async reportServiceRecovery(
    serviceName: MonitoredServiceName,
    latencyMs?: number | null,
    meta?: Record<string, any>,
  ): Promise<void> {
    const now = new Date();
    try {
      const openIncidents = await this.incidentRepo.find({
        where: { serviceName, status: 'OPEN' },
      });

      for (const incident of openIncidents) {
        const durationSeconds = Math.max(
          1,
          Math.round((now.getTime() - incident.startedAt.getTime()) / 1000),
        );
        incident.status = 'RESOLVED';
        incident.resolvedAt = now;
        incident.durationSeconds = durationSeconds;
        await this.incidentRepo.save(incident);

        await this.recordActivity({
          source: 'BACKEND_RENDER',
          category: 'SYSTEM',
          action: 'SERVICE_INCIDENT_RESOLVED',
          outcome: 'SUCCESS',
          serviceName,
          durationMs: durationSeconds * 1000,
          message: `Service ${serviceName} recovered after ${this.formatDuration(durationSeconds)}`,
          metadata: {
            incidentId: incident.id,
            startedAt: incident.startedAt,
            resolvedAt: now,
            durationSeconds,
            previousReason: incident.reason,
          },
        });
      }

      await this.upsertHeartbeat(serviceName, 'UP', {
        latencyMs: latencyMs ?? null,
        lastHealthyAt: now,
        meta,
      });

      if (openIncidents.length > 0) {
        this.appointmentGateway?.emitMonitorServiceStatus({
          serviceName,
          status: 'UP',
          resolvedCount: openIncidents.length,
        });
      }
    } catch (err: any) {
      this.logger.warn(`Failed to record service recovery for ${serviceName}: ${err?.message}`);
    }
  }

  async upsertHeartbeat(
    serviceName: MonitoredServiceName,
    status: ServiceHealthStatus,
    options: {
      latencyMs?: number | null;
      lastHealthyAt?: Date | null;
      lastFailureAt?: Date | null;
      lastFailureReason?: string | null;
      uptimeSince?: Date | null;
      meta?: Record<string, any>;
    } = {},
  ): Promise<ServiceHeartbeat | null> {
    const now = new Date();
    try {
      const existing = await this.heartbeatRepo.findOne({ where: { serviceName } });
      const mergedMeta = this.sanitizeMetadata({
        ...(existing?.meta || {}),
        ...(options.meta || {}),
      });

      const entity = this.heartbeatRepo.create({
        serviceName,
        status,
        latencyMs: options.latencyMs !== undefined ? options.latencyMs : existing?.latencyMs ?? null,
        lastCheckedAt: now,
        lastHealthyAt:
          options.lastHealthyAt !== undefined
            ? options.lastHealthyAt
            : status === 'UP'
              ? now
              : existing?.lastHealthyAt ?? null,
        lastFailureAt:
          options.lastFailureAt !== undefined
            ? options.lastFailureAt
            : existing?.lastFailureAt ?? null,
        lastFailureReason:
          options.lastFailureReason !== undefined
            ? options.lastFailureReason
            : status === 'UP'
              ? null
              : existing?.lastFailureReason ?? null,
        uptimeSince:
          options.uptimeSince !== undefined
            ? options.uptimeSince
            : existing?.uptimeSince ?? (status === 'UP' ? now : null),
        meta: mergedMeta,
      });

      return await this.heartbeatRepo.save(entity);
    } catch (err: any) {
      this.logger.warn(`Failed to upsert heartbeat for ${serviceName}: ${err?.message}`);
      return null;
    }
  }

  /**
   * Detects prior Render downtime / cold sleep on startup and initializes baseline heartbeats.
   */
  async handleBackendStartup(): Promise<void> {
    const now = new Date();
    const renderMeta = this.getBackendRuntimeMeta();

    const prevBackend = await this.heartbeatRepo.findOne({
      where: { serviceName: 'BACKEND_API' },
    });

    if (prevBackend?.lastCheckedAt) {
      const gapSeconds = Math.round(
        (now.getTime() - new Date(prevBackend.lastCheckedAt).getTime()) / 1000,
      );
      // If backend was offline for more than 3 minutes, record historical outage window
      if (gapSeconds > 180) {
        const incident = await this.incidentRepo.save(
          this.incidentRepo.create({
            serviceName: 'BACKEND_API',
            status: 'RESOLVED',
            severity: 'CRITICAL',
            reason: `Render Backend instance was offline, sleeping, or restarting (${this.formatDuration(gapSeconds)} gap since last heartbeat).`,
            errorCode: 'BACKEND_RESTART_GAP',
            source: 'STARTUP_RECOVERY',
            startedAt: prevBackend.lastCheckedAt,
            resolvedAt: now,
            durationSeconds: gapSeconds,
            failureCount: 1,
            lastErrorAt: now,
            details: {
              previousCheckedAt: prevBackend.lastCheckedAt,
              recoveredAt: now,
              renderMeta,
            },
          }),
        );

        this.logger.warn(
          `Detected previous backend downtime of ${this.formatDuration(gapSeconds)} (Incident ${incident.id})`,
        );
      }
    }

    await this.upsertHeartbeat('BACKEND_API', 'UP', {
      latencyMs: 1,
      lastHealthyAt: now,
      uptimeSince: this.startupTime,
      meta: renderMeta,
    });

    await this.recordActivity({
      source: 'BACKEND_RENDER',
      category: 'SYSTEM',
      action: 'SERVER_STARTUP',
      actorRole: 'SYSTEM',
      outcome: 'SUCCESS',
      serviceName: 'BACKEND_API',
      message: `CareUp Backend started on ${renderMeta.platform} (${renderMeta.environment})`,
      metadata: renderMeta,
    });

    await this.runHealthProbe('STARTUP_PROBE');
  }

  /**
   * Runs active health probes across DB, Backend, WebSocket, and external providers.
   */
  async runHealthProbe(trigger = 'HEALTH_PROBE'): Promise<ServiceHeartbeat[]> {
    const now = new Date();

    // 1. PostgreSQL / Neon Database probe
    const dbStart = Date.now();
    try {
      await this.dataSource.query('SELECT 1');
      const dbLatency = Date.now() - dbStart;
      await this.reportServiceRecovery('DATABASE', dbLatency, {
        driver: 'postgres',
        poolStatus: 'connected',
      });
    } catch (err: any) {
      await this.reportServiceFailure(
        'DATABASE',
        `PostgreSQL connection check failed: ${err?.message || 'Query error'}`,
        {
          errorCode: err?.code || 'DB_PROBE_FAILED',
          severity: 'CRITICAL',
          source: trigger,
          details: { latencyMs: Date.now() - dbStart },
        },
      );
    }

    // 2. Render Backend API health
    const renderMeta = this.getBackendRuntimeMeta();
    const openBackendIncident = await this.incidentRepo.findOne({
      where: { serviceName: 'BACKEND_API', status: 'OPEN' },
    });
    if (openBackendIncident) {
      // Auto-resolve runtime 5xx spike if no errors in last 3 minutes
      const sinceLastErrorSec =
        (now.getTime() - new Date(openBackendIncident.lastErrorAt).getTime()) / 1000;
      if (sinceLastErrorSec > 180) {
        await this.reportServiceRecovery('BACKEND_API', 1, renderMeta);
      } else {
        await this.upsertHeartbeat('BACKEND_API', openBackendIncident.severity === 'CRITICAL' ? 'DOWN' : 'DEGRADED', {
          meta: renderMeta,
        });
      }
    } else {
      await this.upsertHeartbeat('BACKEND_API', 'UP', {
        latencyMs: 1,
        lastHealthyAt: now,
        uptimeSince: this.startupTime,
        meta: renderMeta,
      });
    }

    // 3. WebSocket / Socket.IO Gateway
    const wsStats = this.appointmentGateway?.getConnectionStats();
    if (wsStats) {
      await this.upsertHeartbeat('WEBSOCKET', 'UP', {
        latencyMs: 1,
        lastHealthyAt: now,
        uptimeSince: this.startupTime,
        meta: wsStats,
      });
    } else {
      await this.upsertHeartbeat('WEBSOCKET', 'DEGRADED', {
        lastFailureReason: 'Socket.IO gateway reference unavailable',
      });
    }

    // 4. Email Service (Brevo)
    const brevoKey = this.configService.get<string>('BREVO_API_KEY') || '';
    const emailConfigured = Boolean(brevoKey && brevoKey !== 'your_brevo_api_key_here');
    const openEmailIncident = await this.incidentRepo.findOne({
      where: { serviceName: 'EMAIL_SERVICE', status: 'OPEN' },
    });
    if (!openEmailIncident) {
      await this.upsertHeartbeat(
        'EMAIL_SERVICE',
        emailConfigured ? 'UP' : 'UNCONFIGURED',
        {
          meta: {
            provider: 'Brevo SMTP/API',
            mode: emailConfigured ? 'live' : 'mock',
          },
        },
      );
    }

    // 5. WhatsApp (Vonage Messages)
    const vonageAppId = this.configService.get<string>('VONAGE_APPLICATION_ID');
    const vonageKey = this.configService.get<string>('VONAGE_API_KEY');
    const waConfigured = Boolean(
      (vonageAppId || (vonageKey && !vonageKey.includes('your_'))),
    );
    const openWaIncident = await this.incidentRepo.findOne({
      where: { serviceName: 'WHATSAPP_SERVICE', status: 'OPEN' },
    });
    if (!openWaIncident) {
      await this.upsertHeartbeat(
        'WHATSAPP_SERVICE',
        waConfigured ? 'UP' : 'UNCONFIGURED',
        {
          meta: {
            provider: 'Vonage Messages API',
            sandbox: this.configService.get<string>('VONAGE_USE_SANDBOX') !== 'false',
          },
        },
      );
    }

    // 6. SMS (Vonage REST)
    const vonageSecret = this.configService.get<string>('VONAGE_API_SECRET');
    const smsConfigured = Boolean(
      vonageKey &&
        vonageSecret &&
        !vonageKey.includes('your_') &&
        !vonageKey.includes('placeholder'),
    );
    const openSmsIncident = await this.incidentRepo.findOne({
      where: { serviceName: 'SMS_SERVICE', status: 'OPEN' },
    });
    if (!openSmsIncident) {
      await this.upsertHeartbeat(
        'SMS_SERVICE',
        smsConfigured ? 'UP' : 'UNCONFIGURED',
        {
          meta: {
            provider: 'Vonage SMS REST API',
            senderId: this.configService.get<string>('VONAGE_SMS_FROM') || 'CareUp',
          },
        },
      );
    }

    // 7. Payment Gateway (Razorpay)
    const rzpKey = this.configService.get<string>('RAZORPAY_KEY_ID') || '';
    const rzpSecret = this.configService.get<string>('RAZORPAY_KEY_SECRET') || '';
    const rzpLive = Boolean(
      rzpKey &&
        rzpSecret &&
        !rzpKey.startsWith('mock_') &&
        !rzpKey.startsWith('your_'),
    );
    const openPayIncident = await this.incidentRepo.findOne({
      where: { serviceName: 'PAYMENT_GATEWAY', status: 'OPEN' },
    });
    if (!openPayIncident) {
      await this.upsertHeartbeat(
        'PAYMENT_GATEWAY',
        rzpLive ? 'UP' : 'UNCONFIGURED',
        {
          meta: {
            provider: 'Razorpay',
            mode: rzpLive ? 'configured' : 'mock_sandbox',
          },
        },
      );
    }

    // 8. Google Gemini AI Assistant
    const geminiKey = this.configService.get<string>('GEMINI_API_KEY') || '';
    const geminiConfigured = Boolean(
      geminiKey && !geminiKey.includes('your_gemini_api_key'),
    );
    const openAiIncident = await this.incidentRepo.findOne({
      where: { serviceName: 'AI_ASSISTANT', status: 'OPEN' },
    });
    if (!openAiIncident) {
      await this.upsertHeartbeat(
        'AI_ASSISTANT',
        geminiConfigured ? 'UP' : 'UNCONFIGURED',
        {
          meta: {
            provider: 'Google Gemini Free Tier',
            model: this.configService.get<string>('GEMINI_MODEL') || 'gemini-2.0-flash',
          },
        },
      );
    }

    // 9. Vercel Frontend Heartbeat check
    const existingFrontend = await this.heartbeatRepo.findOne({
      where: { serviceName: 'FRONTEND_VERCEL' },
    });
    if (!existingFrontend) {
      await this.upsertHeartbeat('FRONTEND_VERCEL', 'UNCONFIGURED', {
        meta: {
          note: 'Waiting for first heartbeat from Next.js Vercel frontend',
        },
      });
    } else if (existingFrontend.lastHealthyAt) {
      const ageSec =
        (now.getTime() - new Date(existingFrontend.lastHealthyAt).getTime()) / 1000;
      if (ageSec > 600 && existingFrontend.status === 'UP') {
        await this.upsertHeartbeat('FRONTEND_VERCEL', 'DEGRADED', {
          lastFailureReason: `No heartbeat from Vercel frontend for ${this.formatDuration(Math.round(ageSec))}`,
        });
      }
    }

    return this.getOrderedHeartbeats();
  }

  /**
   * Handles telemetry events coming from the Vercel Next.js frontend (client or SSR proxy).
   */
  async recordFrontendTelemetry(
    events: FrontendTelemetryEvent[],
    reqMeta: { ipAddress?: string | null; userAgent?: string | null; vercelMeta?: Record<string, any> },
  ): Promise<{ accepted: number }> {
    let accepted = 0;

    for (const evt of events.slice(0, 25)) {
      if (!evt || !evt.type) continue;

      if (evt.type === 'HEARTBEAT') {
        await this.reportServiceRecovery('FRONTEND_VERCEL', evt.durationMs ?? null, {
          ...(evt.metadata || {}),
          ...(reqMeta.vercelMeta || {}),
        });
        accepted += 1;
        continue;
      }

      if (evt.type === 'API_FAILURE') {
        const targetService: MonitoredServiceName =
          evt.serviceName || 'BACKEND_API';

        // If frontend buffered an outage with start & end times, record the exact historical outage
        if (evt.startedAt && evt.resolvedAt) {
          const startedAt = new Date(evt.startedAt);
          const resolvedAt = new Date(evt.resolvedAt);
          const durationSeconds = Math.max(
            1,
            Math.round((resolvedAt.getTime() - startedAt.getTime()) / 1000),
          );
          await this.incidentRepo.save(
            this.incidentRepo.create({
              serviceName: targetService,
              status: 'RESOLVED',
              severity: 'CRITICAL',
              reason: evt.errorReason || evt.message || 'Backend unreachable from Vercel frontend',
              errorCode: evt.statusCode ? `HTTP_${evt.statusCode}` : 'NETWORK_UNREACHABLE',
              source: 'FRONTEND_REPORT',
              startedAt,
              resolvedAt,
              durationSeconds,
              failureCount: 1,
              lastErrorAt: resolvedAt,
              details: this.sanitizeMetadata({
                path: evt.path,
                ...(evt.metadata || {}),
                ...(reqMeta.vercelMeta || {}),
              }),
            }),
          );
        } else {
          await this.reportServiceFailure(
            targetService,
            evt.errorReason || evt.message || `Frontend API failure on ${evt.path}`,
            {
              errorCode: evt.statusCode ? `HTTP_${evt.statusCode}` : 'FRONTEND_API_ERROR',
              severity: !evt.statusCode || evt.statusCode >= 500 ? 'CRITICAL' : 'DEGRADED',
              source: 'FRONTEND_REPORT',
              details: {
                path: evt.path,
                ...(evt.metadata || {}),
                ...(reqMeta.vercelMeta || {}),
              },
            },
          );
        }

        await this.recordActivity({
          source: 'FRONTEND_VERCEL',
          category: 'CLIENT_ERROR',
          action: evt.action || 'FRONTEND_API_FAILURE',
          actorUserId: evt.actorUserId || null,
          actorEmail: evt.actorEmail || null,
          actorRole: evt.actorRole || null,
          path: evt.path || null,
          statusCode: evt.statusCode ?? null,
          outcome: 'ERROR',
          durationMs: evt.durationMs ?? null,
          ipAddress: reqMeta.ipAddress || null,
          userAgent: reqMeta.userAgent || null,
          environment: evt.metadata?.vercelEnv || 'vercel',
          serviceName: targetService,
          message: evt.message || `Frontend request to ${evt.path} failed`,
          errorReason: evt.errorReason || null,
          metadata: {
            ...(evt.metadata || {}),
            ...(reqMeta.vercelMeta || {}),
          },
        });
        accepted += 1;
        continue;
      }

      if (evt.type === 'CLIENT_ERROR') {
        await this.recordActivity({
          source: 'FRONTEND_VERCEL',
          category: 'CLIENT_ERROR',
          action: evt.action || 'CLIENT_JS_ERROR',
          actorUserId: evt.actorUserId || null,
          actorEmail: evt.actorEmail || null,
          actorRole: evt.actorRole || null,
          method: 'UI',
          path: evt.path || null,
          outcome: 'ERROR',
          ipAddress: reqMeta.ipAddress || null,
          userAgent: reqMeta.userAgent || null,
          environment: evt.metadata?.vercelEnv || 'vercel',
          serviceName: 'FRONTEND_VERCEL',
          message: evt.message || 'Unhandled frontend runtime error',
          errorReason: evt.errorReason || evt.message || 'Client JS error',
          metadata: {
            ...(evt.metadata || {}),
            ...(reqMeta.vercelMeta || {}),
          },
        });
        accepted += 1;
        continue;
      }

      // PAGE_VIEW or USER_ACTION
      await this.recordActivity({
        source: 'FRONTEND_VERCEL',
        category: evt.type === 'PAGE_VIEW' ? 'PAGE_VIEW' : 'API',
        action: evt.action || (evt.type === 'PAGE_VIEW' ? 'PAGE_VIEW' : 'UI_ACTION'),
        actorUserId: evt.actorUserId || null,
        actorEmail: evt.actorEmail || null,
        actorRole: evt.actorRole || null,
        method: 'UI',
        path: evt.path || null,
        statusCode: 200,
        outcome: 'SUCCESS',
        durationMs: evt.durationMs ?? null,
        ipAddress: reqMeta.ipAddress || null,
        userAgent: reqMeta.userAgent || null,
        environment: evt.metadata?.vercelEnv || 'vercel',
        serviceName: 'FRONTEND_VERCEL',
        message: evt.message || `Visited ${evt.path || '/'}`,
        metadata: {
          ...(evt.metadata || {}),
          ...(reqMeta.vercelMeta || {}),
        },
      });
      accepted += 1;
    }

    return { accepted };
  }

  /**
   * Returns complete monitoring overview for the Admin Monitor Console.
   */
  async getOverview() {
    const now = new Date();
    const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [
      services,
      openIncidents,
      recentIncidents,
      totalEvents24h,
      loginSuccess24h,
      loginFailed24h,
      errorEvents24h,
      clientErrors24h,
      avgLatencyRaw,
      hourlyBuckets,
    ] = await Promise.all([
      this.getOrderedHeartbeats(),
      this.incidentRepo.find({
        where: { status: 'OPEN' },
        order: { startedAt: 'DESC' },
      }),
      this.incidentRepo.find({
        order: { startedAt: 'DESC' },
        take: 25,
      }),
      this.activityRepo
        .createQueryBuilder('log')
        .where('log.createdAt >= :since24h', { since24h })
        .getCount(),
      this.activityRepo
        .createQueryBuilder('log')
        .where('log.createdAt >= :since24h', { since24h })
        .andWhere("log.category = 'AUTH'")
        .andWhere("log.outcome = 'SUCCESS'")
        .andWhere("log.action LIKE '%LOGIN%'")
        .getCount(),
      this.activityRepo
        .createQueryBuilder('log')
        .where('log.createdAt >= :since24h', { since24h })
        .andWhere("log.category = 'AUTH'")
        .andWhere("log.outcome != 'SUCCESS'")
        .getCount(),
      this.activityRepo
        .createQueryBuilder('log')
        .where('log.createdAt >= :since24h', { since24h })
        .andWhere("log.outcome IN ('ERROR', 'FAILED')")
        .getCount(),
      this.activityRepo
        .createQueryBuilder('log')
        .where('log.createdAt >= :since24h', { since24h })
        .andWhere("log.category = 'CLIENT_ERROR'")
        .getCount(),
      this.activityRepo
        .createQueryBuilder('log')
        .select('AVG(log.durationMs)', 'avgMs')
        .where('log.createdAt >= :since24h', { since24h })
        .andWhere('log.durationMs IS NOT NULL')
        .getRawOne(),
      this.activityRepo.query(
        `
        SELECT
          date_trunc('hour', "createdAt") AS bucket,
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE "outcome" IN ('ERROR', 'FAILED'))::int AS failures,
          COUNT(*) FILTER (WHERE "category" = 'AUTH')::int AS logins
        FROM "system_activity_logs"
        WHERE "createdAt" >= $1
        GROUP BY bucket
        ORDER BY bucket ASC
        `,
        [since24h],
      ),
    ]);

    const upCount = services.filter((s) => s.status === 'UP').length;
    const configuredServices = services.filter((s) => s.status !== 'UNCONFIGURED');
    const healthScore =
      configuredServices.length > 0
        ? Math.round((upCount / configuredServices.length) * 100)
        : 100;

    return {
      message: 'System monitoring overview retrieved',
      data: {
        summary: {
          healthScore,
          servicesUp: upCount,
          totalServices: services.length,
          configuredServices: configuredServices.length,
          activeIncidents: openIncidents.length,
          totalEvents24h,
          loginSuccess24h,
          loginFailed24h,
          errorEvents24h,
          clientErrors24h,
          avgLatencyMs: avgLatencyRaw?.avgMs ? Math.round(Number(avgLatencyRaw.avgMs)) : 0,
          backendUptimeSeconds: Math.round(process.uptime()),
          serverTime: now.toISOString(),
        },
        services,
        openIncidents: openIncidents.map((i) => this.enrichIncident(i, now)),
        recentIncidents: recentIncidents.map((i) => this.enrichIncident(i, now)),
        hourlyTimeline: hourlyBuckets,
        runtime: this.getBackendRuntimeMeta(),
      },
    };
  }

  /**
   * Paginated, filterable activity audit trail across the entire web application.
   */
  async getActivityLogs(params: {
    page?: number;
    limit?: number;
    search?: string;
    category?: string;
    outcome?: string;
    source?: string;
    role?: string;
    serviceName?: string;
    from?: string;
    to?: string;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 30));

    const qb = this.activityRepo
      .createQueryBuilder('log')
      .orderBy('log.createdAt', 'DESC');

    if (params.category && params.category !== 'ALL') {
      qb.andWhere('log.category = :category', { category: params.category });
    }
    if (params.outcome && params.outcome !== 'ALL') {
      qb.andWhere('log.outcome = :outcome', { outcome: params.outcome });
    }
    if (params.source && params.source !== 'ALL') {
      qb.andWhere('log.source = :source', { source: params.source });
    }
    if (params.role && params.role !== 'ALL') {
      qb.andWhere('log.actorRole = :role', { role: params.role });
    }
    if (params.serviceName && params.serviceName !== 'ALL') {
      qb.andWhere('log.serviceName = :serviceName', {
        serviceName: params.serviceName,
      });
    }
    if (params.from) {
      qb.andWhere('log.createdAt >= :from', { from: new Date(params.from) });
    }
    if (params.to) {
      qb.andWhere('log.createdAt <= :to', { to: new Date(params.to) });
    }
    if (params.search && params.search.trim()) {
      const q = `%${params.search.trim()}%`;
      qb.andWhere(
        '(log.actorEmail ILIKE :q OR log.action ILIKE :q OR log.path ILIKE :q OR log.message ILIKE :q OR log.errorReason ILIKE :q OR log.ipAddress ILIKE :q)',
        { q },
      );
    }

    const [items, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      message: 'Activity logs retrieved',
      data: items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Paginated service incident history with exact start/end/duration and failure reasons.
   */
  async getIncidents(params: {
    page?: number;
    limit?: number;
    status?: string;
    serviceName?: string;
    severity?: string;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 25));

    const qb = this.incidentRepo
      .createQueryBuilder('inc')
      .orderBy('inc.startedAt', 'DESC');

    if (params.status && params.status !== 'ALL') {
      qb.andWhere('inc.status = :status', { status: params.status });
    }
    if (params.serviceName && params.serviceName !== 'ALL') {
      qb.andWhere('inc.serviceName = :serviceName', {
        serviceName: params.serviceName,
      });
    }
    if (params.severity && params.severity !== 'ALL') {
      qb.andWhere('inc.severity = :severity', { severity: params.severity });
    }

    const [items, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const now = new Date();
    return {
      message: 'Service incidents retrieved',
      data: items.map((inc) => this.enrichIncident(inc, now)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async resolveIncidentManually(
    incidentId: string,
    adminId: string,
    note?: string,
  ) {
    const incident = await this.incidentRepo.findOne({ where: { id: incidentId } });
    if (!incident) {
      throw new NotFoundException(`Incident ${incidentId} not found`);
    }

    const now = new Date();
    if (incident.status !== 'RESOLVED') {
      incident.status = 'RESOLVED';
      incident.resolvedAt = now;
      incident.durationSeconds = Math.max(
        1,
        Math.round((now.getTime() - incident.startedAt.getTime()) / 1000),
      );
      incident.details = {
        ...(incident.details || {}),
        resolvedByAdminId: adminId,
        resolutionNote: note || 'Manually resolved by system administrator',
      };
      await this.incidentRepo.save(incident);
    }

    await this.upsertHeartbeat(incident.serviceName, 'UP', {
      lastHealthyAt: now,
    });

    await this.recordActivity({
      source: 'BACKEND_RENDER',
      category: 'ADMIN',
      action: 'INCIDENT_MANUALLY_RESOLVED',
      actorUserId: adminId,
      actorRole: 'ADMIN',
      outcome: 'SUCCESS',
      serviceName: incident.serviceName,
      message: `Admin resolved ${incident.serviceName} incident (${incident.id})`,
      metadata: { incidentId: incident.id, note },
    });

    return {
      message: 'Incident marked as resolved',
      data: this.enrichIncident(incident, now),
    };
  }

  private async getOrderedHeartbeats(): Promise<ServiceHeartbeat[]> {
    const rows = await this.heartbeatRepo.find();
    const map = new Map(rows.map((r) => [r.serviceName, r]));
    return ALL_SERVICES.map(
      (name) =>
        map.get(name) ||
        this.heartbeatRepo.create({
          serviceName: name,
          status: 'UNCONFIGURED',
          latencyMs: null,
          lastCheckedAt: new Date(),
          lastHealthyAt: null,
          lastFailureAt: null,
          lastFailureReason: null,
          uptimeSince: null,
          meta: null,
        }),
    );
  }

  private enrichIncident(inc: ServiceIncident, now: Date) {
    const liveDuration =
      inc.status === 'OPEN'
        ? Math.max(1, Math.round((now.getTime() - new Date(inc.startedAt).getTime()) / 1000))
        : inc.durationSeconds ??
          (inc.resolvedAt
            ? Math.max(
                1,
                Math.round(
                  (new Date(inc.resolvedAt).getTime() - new Date(inc.startedAt).getTime()) / 1000,
                ),
              )
            : 0);

    return {
      ...inc,
      durationSeconds: liveDuration,
      durationFormatted: this.formatDuration(liveDuration),
    };
  }

  private getBackendRuntimeMeta() {
    const mem = process.memoryUsage();
    const isRender = Boolean(
      process.env.RENDER || process.env.RENDER_SERVICE_NAME || process.env.RENDER_EXTERNAL_URL,
    );
    return {
      platform: isRender ? 'Render' : 'Local Node.js',
      environment: this.environment,
      serviceName: process.env.RENDER_SERVICE_NAME || 'careup-backend',
      externalUrl: process.env.RENDER_EXTERNAL_URL || process.env.APP_BASE_URL || null,
      gitCommit: process.env.RENDER_GIT_COMMIT
        ? process.env.RENDER_GIT_COMMIT.slice(0, 7)
        : null,
      nodeVersion: process.version,
      uptimeSeconds: Math.round(process.uptime()),
      memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
      memoryHeapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
    };
  }

  private formatDuration(totalSeconds: number): string {
    if (totalSeconds < 60) return `${totalSeconds}s`;
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    if (mins < 60) return `${mins}m ${secs}s`;
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    if (hours < 24) return `${hours}h ${remMins}m`;
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `${days}d ${remHours}h`;
  }
}
