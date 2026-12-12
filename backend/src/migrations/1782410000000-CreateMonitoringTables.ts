import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMonitoringTables1782410000000 implements MigrationInterface {
  name = 'CreateMonitoringTables1782410000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "system_activity_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "source" character varying(32) NOT NULL DEFAULT 'BACKEND_RENDER',
        "category" character varying(32) NOT NULL DEFAULT 'API',
        "action" character varying(120) NOT NULL,
        "actorUserId" uuid,
        "actorEmail" character varying(255),
        "actorRole" character varying(32),
        "method" character varying(16),
        "path" character varying(500),
        "statusCode" integer,
        "outcome" character varying(24) NOT NULL DEFAULT 'SUCCESS',
        "durationMs" integer,
        "ipAddress" character varying(128),
        "userAgent" character varying(500),
        "environment" character varying(64),
        "serviceName" character varying(64),
        "message" text,
        "errorReason" text,
        "metadata" jsonb,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_system_activity_logs" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_system_activity_logs_createdAt"
      ON "system_activity_logs" ("createdAt")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_system_activity_logs_category_createdAt"
      ON "system_activity_logs" ("category", "createdAt")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_system_activity_logs_outcome_createdAt"
      ON "system_activity_logs" ("outcome", "createdAt")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_system_activity_logs_actorUserId_createdAt"
      ON "system_activity_logs" ("actorUserId", "createdAt")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_system_activity_logs_actorEmail"
      ON "system_activity_logs" ("actorEmail")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_system_activity_logs_serviceName_createdAt"
      ON "system_activity_logs" ("serviceName", "createdAt")
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "service_incidents" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "serviceName" character varying(64) NOT NULL,
        "status" character varying(24) NOT NULL DEFAULT 'OPEN',
        "severity" character varying(24) NOT NULL DEFAULT 'DEGRADED',
        "reason" text NOT NULL,
        "errorCode" character varying(100),
        "source" character varying(32) NOT NULL DEFAULT 'RUNTIME_ERROR',
        "startedAt" TIMESTAMP NOT NULL,
        "resolvedAt" TIMESTAMP,
        "durationSeconds" integer,
        "failureCount" integer NOT NULL DEFAULT 1,
        "lastErrorAt" TIMESTAMP NOT NULL,
        "details" jsonb,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_service_incidents" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_service_incidents_serviceName_status"
      ON "service_incidents" ("serviceName", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_service_incidents_startedAt"
      ON "service_incidents" ("startedAt")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_service_incidents_status_startedAt"
      ON "service_incidents" ("status", "startedAt")
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "service_heartbeats" (
        "serviceName" character varying(64) NOT NULL,
        "status" character varying(24) NOT NULL DEFAULT 'UP',
        "latencyMs" integer,
        "lastCheckedAt" TIMESTAMP NOT NULL,
        "lastHealthyAt" TIMESTAMP,
        "lastFailureAt" TIMESTAMP,
        "lastFailureReason" text,
        "uptimeSince" TIMESTAMP,
        "meta" jsonb,
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_service_heartbeats" PRIMARY KEY ("serviceName")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "service_heartbeats"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_service_incidents_status_startedAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_service_incidents_startedAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_service_incidents_serviceName_status"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "service_incidents"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_system_activity_logs_serviceName_createdAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_system_activity_logs_actorEmail"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_system_activity_logs_actorUserId_createdAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_system_activity_logs_outcome_createdAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_system_activity_logs_category_createdAt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_system_activity_logs_createdAt"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "system_activity_logs"`);
  }
}
