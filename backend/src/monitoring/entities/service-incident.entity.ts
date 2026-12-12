import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type MonitoredServiceName =
  | 'BACKEND_API'
  | 'FRONTEND_VERCEL'
  | 'DATABASE'
  | 'WEBSOCKET'
  | 'EMAIL_SERVICE'
  | 'WHATSAPP_SERVICE'
  | 'SMS_SERVICE'
  | 'PAYMENT_GATEWAY'
  | 'AI_ASSISTANT';

export type IncidentStatus = 'OPEN' | 'RESOLVED';
export type IncidentSeverity = 'CRITICAL' | 'DEGRADED' | 'WARNING';

@Entity('service_incidents')
@Index(['serviceName', 'status'])
@Index(['startedAt'])
@Index(['status', 'startedAt'])
export class ServiceIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 64 })
  serviceName: MonitoredServiceName;

  @Column({ type: 'varchar', length: 24, default: 'OPEN' })
  status: IncidentStatus;

  @Column({ type: 'varchar', length: 24, default: 'DEGRADED' })
  severity: IncidentSeverity;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  errorCode: string | null;

  @Column({ type: 'varchar', length: 32, default: 'RUNTIME_ERROR' })
  source: string;

  @Column({ type: 'timestamp' })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  durationSeconds: number | null;

  @Column({ type: 'int', default: 1 })
  failureCount: number;

  @Column({ type: 'timestamp' })
  lastErrorAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any> | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
