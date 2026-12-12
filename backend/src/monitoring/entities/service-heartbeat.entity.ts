import {
  Entity,
  PrimaryColumn,
  Column,
  UpdateDateColumn,
} from 'typeorm';
import type { MonitoredServiceName } from './service-incident.entity';

export type ServiceHealthStatus = 'UP' | 'DEGRADED' | 'DOWN' | 'UNCONFIGURED';

@Entity('service_heartbeats')
export class ServiceHeartbeat {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  serviceName: MonitoredServiceName;

  @Column({ type: 'varchar', length: 24, default: 'UP' })
  status: ServiceHealthStatus;

  @Column({ type: 'int', nullable: true })
  latencyMs: number | null;

  @Column({ type: 'timestamp' })
  lastCheckedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastHealthyAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  lastFailureAt: Date | null;

  @Column({ type: 'text', nullable: true })
  lastFailureReason: string | null;

  @Column({ type: 'timestamp', nullable: true })
  uptimeSince: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  meta: Record<string, any> | null;

  @UpdateDateColumn()
  updatedAt: Date;
}
