import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { MonitoringService } from './monitoring.service';
import { SystemActivityLog } from './entities/system-activity-log.entity';

@Injectable()
export class MonitoringScheduler {
  private readonly logger = new Logger(MonitoringScheduler.name);

  constructor(
    private readonly monitoringService: MonitoringService,
    @InjectRepository(SystemActivityLog)
    private readonly activityRepo: Repository<SystemActivityLog>,
  ) {}

  /**
   * Periodic health check every 60 seconds across DB, Backend, WebSocket, and providers.
   */
  @Cron('0 * * * * *')
  async handleHealthCheckCron() {
    try {
      await this.monitoringService.runHealthProbe('CRON_PROBE');
    } catch (err: any) {
      this.logger.warn(`Scheduled health probe error: ${err?.message}`);
    }
  }

  /**
   * Daily retention cleanup: keep 30 days of granular activity logs.
   */
  @Cron('0 15 3 * * *')
  async cleanupOldLogs() {
    try {
      const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const res = await this.activityRepo.delete({
        createdAt: LessThan(cutoff),
      });
      if (res.affected && res.affected > 0) {
        this.logger.log(`Retention cleanup removed ${res.affected} logs older than 30 days.`);
      }
    } catch (err: any) {
      this.logger.warn(`Failed to run monitoring log cleanup: ${err?.message}`);
    }
  }
}
