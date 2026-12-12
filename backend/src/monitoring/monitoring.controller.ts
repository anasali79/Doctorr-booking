import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  BadRequestException,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  MonitoringService,
  FrontendTelemetryEvent,
} from './monitoring.service';

@Controller()
export class MonitoringController {
  constructor(private readonly monitoringService: MonitoringService) {}

  // ─── Public / Vercel Frontend Bridge Endpoints ─────────────────────────────

  @Get('monitor/ping')
  @HttpCode(HttpStatus.OK)
  ping() {
    return {
      status: 'ok',
      service: 'careup-backend',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    };
  }

  @Post('monitor/ingest')
  @HttpCode(HttpStatus.ACCEPTED)
  async ingestFrontendTelemetry(
    @Body()
    body: {
      events?: FrontendTelemetryEvent[];
      event?: FrontendTelemetryEvent;
    },
    @Req() req: Request,
  ) {
    const events = Array.isArray(body?.events)
      ? body.events
      : body?.event
        ? [body.event]
        : [];

    if (events.length === 0) {
      return { accepted: 0 };
    }

    const xff = req.headers['x-forwarded-for'];
    const ipAddress =
      typeof xff === 'string' && xff.trim()
        ? xff.split(',')[0].trim()
        : req.ip || req.socket?.remoteAddress || null;

    const vercelMeta = {
      vercelRegion: req.headers['x-vercel-region'] || undefined,
      vercelDeploymentUrl: req.headers['x-vercel-host'] || undefined,
      vercelEnv: req.headers['x-vercel-env'] || undefined,
    };

    return this.monitoringService.recordFrontendTelemetry(events, {
      ipAddress,
      userAgent: req.headers['user-agent'] || null,
      vercelMeta,
    });
  }

  // ─── Admin-Protected Monitoring Console APIs ───────────────────────────────

  @Get('admin/monitor/overview')
  @UseGuards(JwtAuthGuard, AdminGuard)
  getOverview() {
    return this.monitoringService.getOverview();
  }

  @Post('admin/monitor/probe')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @HttpCode(HttpStatus.OK)
  async triggerProbe(@CurrentUser() admin: { id: string }) {
    const services = await this.monitoringService.runHealthProbe('ADMIN_MANUAL_PROBE');
    await this.monitoringService.recordActivity({
      source: 'BACKEND_RENDER',
      category: 'ADMIN',
      action: 'MANUAL_HEALTH_PROBE',
      actorUserId: admin.id,
      actorRole: 'ADMIN',
      outcome: 'SUCCESS',
      message: 'Admin triggered live multi-service health probe',
    });
    return {
      message: 'Live health probe completed',
      data: services,
    };
  }

  @Get('admin/monitor/logs')
  @UseGuards(JwtAuthGuard, AdminGuard)
  getLogs(
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '30',
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('outcome') outcome?: string,
    @Query('source') source?: string,
    @Query('role') role?: string,
    @Query('serviceName') serviceName?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.monitoringService.getActivityLogs({
      page: Math.max(1, parseInt(page) || 1),
      limit: Math.min(100, parseInt(limit) || 30),
      search,
      category,
      outcome,
      source,
      role,
      serviceName,
      from,
      to,
    });
  }

  @Get('admin/monitor/incidents')
  @UseGuards(JwtAuthGuard, AdminGuard)
  getIncidents(
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '25',
    @Query('status') status?: string,
    @Query('serviceName') serviceName?: string,
    @Query('severity') severity?: string,
  ) {
    return this.monitoringService.getIncidents({
      page: Math.max(1, parseInt(page) || 1),
      limit: Math.min(100, parseInt(limit) || 25),
      status,
      serviceName,
      severity,
    });
  }

  @Patch('admin/monitor/incidents/:id/resolve')
  @UseGuards(JwtAuthGuard, AdminGuard)
  resolveIncident(
    @CurrentUser() admin: { id: string },
    @Param(
      'id',
      new ParseUUIDPipe({
        version: '4',
        exceptionFactory: () =>
          new BadRequestException('Invalid incident ID format'),
      }),
    )
    id: string,
    @Body() body?: { note?: string },
  ) {
    return this.monitoringService.resolveIncidentManually(
      id,
      admin.id,
      body?.note,
    );
  }
}
