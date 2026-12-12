import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { MonitoringService } from '../../monitoring/monitoring.service';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('GlobalExceptionFilter');

  constructor(private readonly monitoringService?: MonitoringService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { user?: any }>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | object = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      message = exception.getResponse();
    } else if (exception instanceof Error) {
      message = exception.message || 'Internal server error';
    }

    const errorMessage =
      typeof message === 'object' && message !== null
        ? Array.isArray((message as any).message)
          ? (message as any).message.join('; ')
          : (message as any).message || JSON.stringify(message)
        : String(message);

    if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        'Unhandled exception',
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    // Capture guard/pipe/unhandled exceptions (e.g. 401/403/400/500) that bypass interceptors
    if (this.monitoringService && request && !(request as any).__monitoringLogged) {
      const path = (request.originalUrl || request.url || '').split('?')[0];
      if (!path.startsWith('/api/monitor/ingest')) {
        const isAuthBlock = status === 401 || status === 403;
        const isServerErr = status >= 500;
        if (isAuthBlock || isServerErr) {
          const xff = request.headers?.['x-forwarded-for'];
          const ipAddress =
            typeof xff === 'string' && xff.trim()
              ? xff.split(',')[0].trim()
              : request.ip || null;

          void this.monitoringService.recordActivity({
            source: 'BACKEND_RENDER',
            category: isAuthBlock ? 'AUTH' : 'API',
            action: isAuthBlock
              ? `ACCESS_DENIED_${status}`
              : `UNHANDLED_HTTP_${status}`,
            actorUserId: request.user?.id || request.user?.sub || null,
            actorEmail: request.user?.email || request.body?.email || null,
            actorRole: request.user?.role || 'ANONYMOUS',
            method: request.method,
            path,
            statusCode: status,
            outcome: isServerErr ? 'ERROR' : 'FAILED',
            ipAddress,
            userAgent: (request.headers?.['user-agent'] as string) || null,
            serviceName: 'BACKEND_API',
            message: `${request.method} ${path} rejected (${status})`,
            errorReason: errorMessage,
          });

          if (isServerErr) {
            void this.monitoringService.reportServiceFailure(
              'BACKEND_API',
              `Unhandled ${status} on ${request.method} ${path}: ${errorMessage}`,
              {
                errorCode: `HTTP_${status}`,
                severity: 'CRITICAL',
                source: 'EXCEPTION_FILTER',
                details: {
                  path,
                  method: request.method,
                  stack:
                    exception instanceof Error
                      ? exception.stack?.slice(0, 800)
                      : undefined,
                },
              },
            );
          }
        }
      }
    }

    response.status(status).json(
      typeof message === 'object'
        ? message
        : { statusCode: status, message },
    );
  }
}
