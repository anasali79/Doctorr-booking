import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { MonitoringService } from './monitoring.service';
import { SystemActivityLog } from './entities/system-activity-log.entity';
import { ServiceIncident } from './entities/service-incident.entity';
import { ServiceHeartbeat } from './entities/service-heartbeat.entity';
import { AppointmentGateway } from '../sockets/appointment.gateway';

describe('MonitoringService', () => {
  let service: MonitoringService;
  let activityRepo: any;
  let incidentRepo: any;
  let heartbeatRepo: any;
  let dataSource: any;
  let gateway: any;

  beforeEach(async () => {
    activityRepo = {
      create: jest.fn((v) => v),
      save: jest.fn((v) => Promise.resolve({ id: 'log-1', createdAt: new Date(), ...v })),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(5),
        getRawOne: jest.fn().mockResolvedValue({ avgMs: '42' }),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      })),
      query: jest.fn().mockResolvedValue([]),
    };

    incidentRepo = {
      create: jest.fn((v) => v),
      save: jest.fn((v) => Promise.resolve({ id: 'inc-1', ...v })),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      createQueryBuilder: jest.fn(() => ({
        orderBy: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      })),
    };

    heartbeatRepo = {
      create: jest.fn((v) => v),
      save: jest.fn((v) => Promise.resolve(v)),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
    };

    dataSource = {
      query: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    };

    gateway = {
      emitMonitorEvent: jest.fn(),
      emitMonitorServiceStatus: jest.fn(),
      getConnectionStats: jest.fn().mockReturnValue({
        namespace: '/appointments',
        activeConnections: 3,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MonitoringService,
        { provide: getRepositoryToken(SystemActivityLog), useValue: activityRepo },
        { provide: getRepositoryToken(ServiceIncident), useValue: incidentRepo },
        { provide: getRepositoryToken(ServiceHeartbeat), useValue: heartbeatRepo },
        { provide: DataSource, useValue: dataSource },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue('test') },
        },
        { provide: AppointmentGateway, useValue: gateway },
      ],
    }).compile();

    service = module.get<MonitoringService>(MonitoringService);
  });

  it('should sanitize sensitive fields from metadata before persisting logs', async () => {
    const saved = await service.recordActivity({
      action: 'USER_LOGIN_FAILED',
      category: 'AUTH',
      outcome: 'FAILED',
      metadata: {
        email: 'user@example.com',
        password: 'SuperSecretPassword!',
        nested: { token: 'jwt-secret-token', safeField: 'ok' },
      },
    });

    expect(saved?.metadata).toEqual({
      email: 'user@example.com',
      password: '[REDACTED]',
      nested: {
        token: '[REDACTED]',
        safeField: 'ok',
      },
    });
    expect(gateway.emitMonitorEvent).toHaveBeenCalled();
  });

  it('should open an incident on service failure and compute exact downtime on recovery', async () => {
    const opened = await service.reportServiceFailure(
      'EMAIL_SERVICE',
      'Brevo returned 401 Unauthorized',
      { errorCode: 'BREVO_401', severity: 'CRITICAL' },
    );

    expect(opened).toBeTruthy();
    expect(opened?.status).toBe('OPEN');
    expect(opened?.serviceName).toBe('EMAIL_SERVICE');
    expect(gateway.emitMonitorServiceStatus).toHaveBeenCalled();

    const startedAt = new Date(Date.now() - 12000);
    incidentRepo.find.mockResolvedValue([
      {
        id: 'inc-1',
        serviceName: 'EMAIL_SERVICE',
        status: 'OPEN',
        severity: 'CRITICAL',
        reason: 'Brevo returned 401 Unauthorized',
        startedAt,
        resolvedAt: null,
        durationSeconds: 0,
      },
    ]);

    await service.reportServiceRecovery('EMAIL_SERVICE', 55);

    expect(incidentRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'inc-1',
        status: 'RESOLVED',
      }),
    );
    const savedIncident = incidentRepo.save.mock.calls.find(
      (c: any[]) => c[0].status === 'RESOLVED',
    )?.[0];
    expect(savedIncident.durationSeconds).toBeGreaterThanOrEqual(11);
  });

  it('should handle frontend telemetry heartbeats and buffered outage reports', async () => {
    const res = await service.recordFrontendTelemetry(
      [
        {
          type: 'HEARTBEAT',
          durationMs: 38,
          metadata: { vercelRegion: 'bom1', vercelEnv: 'production' },
        },
        {
          type: 'API_FAILURE',
          path: '/api/appointment/book',
          statusCode: 503,
          startedAt: new Date(Date.now() - 45000).toISOString(),
          resolvedAt: new Date().toISOString(),
          errorReason: 'Render backend cold start timeout',
        },
      ],
      { ipAddress: '1.2.3.4', userAgent: 'Mozilla/5.0' },
    );

    expect(res.accepted).toBe(2);
    expect(incidentRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        serviceName: 'BACKEND_API',
        status: 'RESOLVED',
        source: 'FRONTEND_REPORT',
      }),
    );
  });
});
