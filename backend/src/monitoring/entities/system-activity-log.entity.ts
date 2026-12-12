import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type MonitoringSource =
  | 'BACKEND_RENDER'
  | 'FRONTEND_VERCEL'
  | 'WEBSOCKET'
  | 'SCHEDULER';

export type MonitoringCategory =
  | 'AUTH'
  | 'API'
  | 'PAGE_VIEW'
  | 'CLIENT_ERROR'
  | 'SYSTEM'
  | 'PAYMENT'
  | 'NOTIFICATION'
  | 'AI'
  | 'APPOINTMENT'
  | 'ADMIN';

export type MonitoringOutcome = 'SUCCESS' | 'FAILED' | 'ERROR' | 'WARNING';

@Entity('system_activity_logs')
@Index(['createdAt'])
@Index(['category', 'createdAt'])
@Index(['outcome', 'createdAt'])
@Index(['actorUserId', 'createdAt'])
@Index(['actorEmail'])
@Index(['serviceName', 'createdAt'])
export class SystemActivityLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 32, default: 'BACKEND_RENDER' })
  source: MonitoringSource;

  @Column({ type: 'varchar', length: 32, default: 'API' })
  category: MonitoringCategory;

  @Column({ type: 'varchar', length: 120 })
  action: string;

  @Column({ type: 'uuid', nullable: true })
  actorUserId: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  actorEmail: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  actorRole: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  method: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  path: string | null;

  @Column({ type: 'int', nullable: true })
  statusCode: number | null;

  @Column({ type: 'varchar', length: 24, default: 'SUCCESS' })
  outcome: MonitoringOutcome;

  @Column({ type: 'int', nullable: true })
  durationMs: number | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  ipAddress: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  userAgent: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  environment: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  serviceName: string | null;

  @Column({ type: 'text', nullable: true })
  message: string | null;

  @Column({ type: 'text', nullable: true })
  errorReason: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any> | null;

  @CreateDateColumn()
  createdAt: Date;
}
