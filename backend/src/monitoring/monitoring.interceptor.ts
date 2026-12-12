import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  HttpException,
  Optional,
} from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import type { Request, Response } from 'express';
import { MonitoringService } from './monitoring.service';
import type {
  MonitoringCategory,
  MonitoringOutcome,
} from './entities/system-activity-log.entity';
import type { MonitoredServiceName } from './entities/service-incident.entity';

const SKIP_SUCCESS_GET_PREFIXES = [
  '/api/admin/monitor',
  '/api/monitor/ping',
  '/api/notifications/unread-count',
];

const SKIP_PATHS = ['/api/monitor/ingest'];

@Injectable()
export class MonitoringInterceptor implements NestInterceptor {
  constructor(
    @Optional()
    private readonly monitoringService?: MonitoringService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http' || !this.monitoringService) {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: any }>();
    const res = http.getResponse<Response>();

    const method = req.method?.toUpperCase() || 'GET';
    const path = (req.originalUrl || req.url || '').split('?')[0];

    if (SKIP_PATHS.some((prefix) => path.startsWith(prefix))) {
      return next.handle();
    }

    const startTime = Date.now();

    return next.handle().pipe(
      tap(() => {
        const durationMs = Date.now() - startTime;
        const statusCode = res.statusCode || 200;

        if (
          method === 'GET' &&
          statusCode < 400 &&
          SKIP_SUCCESS_GET_PREFIXES.some((prefix) => path.startsWith(prefix))
        ) {
          return;
        }

        // Capture all mutations, auth requests, and important reads
        const isAuth = path.startsWith('/api/auth') || path.startsWith('/api/admin/auth');
        const isMutation = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
        const isImportantRead =
          path.startsWith('/api/admin/') ||
          path.startsWith('/api/doctor/patients') ||
          path.startsWith('/api/payment/') ||
          path.startsWith('/api/checkin');

        if (!isMutation && !isAuth && !isImportantRead) {
          return;
        }

        // AuthController/AdminService log detailed login/signup events directly; avoid duplicate noise for login success
        if (
          path === '/api/auth/login' ||
          path === '/api/admin/auth/login' ||
          path === '/api/auth/signup'
        ) {
          return;
        }

        const actor = this.extractActor(req);
        const category = this.resolveCategory(path);
        const action = this.resolveAction(method, path);

        void this.monitoringService?.recordActivity({
          source: 'BACKEND_RENDER',
          category,
          action,
          actorUserId: actor.userId,
          actorEmail: actor.email,
          actorRole: actor.role,
          method,
          path,
          statusCode,
          outcome: 'SUCCESS',
          durationMs,
          ipAddress: this.extractIp(req),
          userAgent: req.headers['user-agent'] || null,
          serviceName: this.resolveServiceName(path),
          message: `${actor.email || actor.role || 'Guest'} executed ${method} ${path}`,
          metadata: {
            query: Object.keys(req.query || {}).length > 0 ? req.query : undefined,
            body: method !== 'GET' ? req.body : undefined,
          },
        });
      }),
      catchError((err: any) => {
        (req as any).__monitoringLogged = true;
        const durationMs = Date.now() - startTime;
        const statusCode =
          err instanceof HttpException ? err.getStatus() : err?.status || 500;
        const errorReason = this.extractErrorReason(err);
        const actor = this.extractActor(req);
        const category = this.resolveCategory(path);
        const action = this.resolveAction(method, path, true);
        const outcome: MonitoringOutcome = statusCode >= 500 ? 'ERROR' : 'FAILED';
        const serviceName = this.resolveServiceName(path);

        // Avoid double-logging auth failures already explicitly logged in AuthService/AdminService unless 5xx
        const skipDuplicateAuthFail =
          (path === '/api/auth/login' || path === '/api/admin/auth/login') &&
          statusCode < 500;

        if (!skipDuplicateAuthFail) {
          void this.monitoringService?.recordActivity({
            source: 'BACKEND_RENDER',
            category,
            action,
            actorUserId: actor.userId,
            actorEmail: actor.email,
            actorRole: actor.role,
            method,
            path,
            statusCode,
            outcome,
            durationMs,
            ipAddress: this.extractIp(req),
            userAgent: req.headers['user-agent'] || null,
            serviceName,
            message: `${method} ${path} failed (${statusCode})`,
            errorReason,
            metadata: {
              query: Object.keys(req.query || {}).length > 0 ? req.query : undefined,
              body: method !== 'GET' ? req.body : undefined,
            },
          });
        }

        if (statusCode >= 500) {
          void this.monitoringService?.reportServiceFailure(
            serviceName || 'BACKEND_API',
            `${method} ${path} returned HTTP ${statusCode}: ${errorReason}`,
            {
              errorCode: `HTTP_${statusCode}`,
              severity: 'CRITICAL',
              source: 'RUNTIME_ERROR',
              details: {
                method,
                path,
                statusCode,
                actorEmail: actor.email,
                stack: err?.stack ? String(err.stack).slice(0, 800) : undefined,
              },
            },
          );
        }

        return throwError(() => err);
      }),
    );
  }

  private extractActor(req: Request & { user?: any }) {
    const user = req.user;
    const bodyEmail =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : null;

    return {
      userId: user?.id || user?.sub || null,
      email: user?.email || bodyEmail || null,
      role: user?.role || (bodyEmail ? 'ANONYMOUS' : 'ANONYMOUS'),
    };
  }

  private extractIp(req: Request): string | null {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      return xff.split(',')[0].trim();
    }
    if (Array.isArray(xff) && xff.length > 0) {
      return xff[0].trim();
    }
    return req.ip || req.socket?.remoteAddress || null;
  }

  private extractErrorReason(err: any): string {
    if (err instanceof HttpException) {
      const resp = err.getResponse();
      if (typeof resp === 'string') return resp;
      if (resp && typeof resp === 'object') {
        const msg = (resp as any).message;
        if (Array.isArray(msg)) return msg.join('; ');
        if (typeof msg === 'string') return msg;
      }
    }
    return err?.message || 'Internal server error';
  }

  private resolveCategory(path: string): MonitoringCategory {
    if (path.startsWith('/api/auth') || path.startsWith('/api/admin/auth')) {
      return 'AUTH';
    }
    if (path.startsWith('/api/payment')) return 'PAYMENT';
    if (path.startsWith('/api/ai')) return 'AI';
    if (path.startsWith('/api/notifications') || path.startsWith('/webhooks')) {
      return 'NOTIFICATION';
    }
    if (path.startsWith('/api/appointment') || path.startsWith('/api/checkin')) {
      return 'APPOINTMENT';
    }
    if (path.startsWith('/api/admin')) return 'ADMIN';
    return 'API';
  }

  private resolveServiceName(path: string): MonitoredServiceName {
    if (path.startsWith('/api/ai')) return 'AI_ASSISTANT';
    if (path.startsWith('/api/payment')) return 'PAYMENT_GATEWAY';
    return 'BACKEND_API';
  }

  private resolveAction(method: string, path: string, isError = false): string {
    const clean = path
      .replace(/^\/api\//, '')
      .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:id')
      .replace(/[^\w/:-]/g, '')
      .toUpperCase()
      .replace(/[/:]+/g, '_');
    return `${method}_${clean || 'ROOT'}${isError ? '_FAILED' : ''}`.slice(0, 120);
  }
}
