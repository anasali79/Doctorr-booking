import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SystemActivityLog } from './entities/system-activity-log.entity';
import { ServiceIncident } from './entities/service-incident.entity';
import { ServiceHeartbeat } from './entities/service-heartbeat.entity';
import { MonitoringService } from './monitoring.service';
import { MonitoringController } from './monitoring.controller';
import { MonitoringScheduler } from './monitoring.scheduler';
import { MonitoringInterceptor } from './monitoring.interceptor';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      SystemActivityLog,
      ServiceIncident,
      ServiceHeartbeat,
    ]),
  ],
  controllers: [MonitoringController],
  providers: [
    MonitoringService,
    MonitoringScheduler,
    {
      provide: APP_INTERCEPTOR,
      useClass: MonitoringInterceptor,
    },
  ],
  exports: [MonitoringService],
})
export class MonitoringModule {}
