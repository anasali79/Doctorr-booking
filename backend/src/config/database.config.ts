import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity';
import { Doctor } from '../doctor/entities/doctor.entity';
import { Patient } from '../patient/entities/patient.entity';
import { RecurringAvailability } from '../doctor/entities/recurring-availability.entity';
import { CustomAvailability } from '../doctor/entities/custom-availability.entity';
import { Appointment } from '../appointment/entities/appointment.entity';
import { Notification } from '../notification/entities/notification.entity';
import { NotificationPreference } from '../notification/entities/notification-preference.entity';
import { NotificationDelivery } from '../notification/entities/notification-delivery.entity';
import { DoctorLeave } from '../doctor/entities/leave.entity';
import { CheckInRequest } from '../check-in/entities/check-in-request.entity';
import { Payment } from '../payment/entities/payment.entity';
import { Refund } from '../payment/entities/refund.entity';
import { WebhookEvent } from '../payment/entities/webhook-event.entity';
import { ReminderJob } from '../reminder/entities/reminder-job.entity';
import { Prescription } from '../prescription/entities/prescription.entity';
import { DoctorVerification } from '../doctor/entities/doctor-verification.entity';
import { AdminAuditLog } from '../admin/entities/admin-audit-log.entity';
import { AppointmentRescheduleRequest } from '../appointment/entities/appointment-reschedule-request.entity';
import { Receptionist } from '../receptionist/entities/receptionist.entity';
import { PatientMedicalHistoryLog } from '../patient/entities/patient-medical-history-log.entity';
import { SystemActivityLog } from '../monitoring/entities/system-activity-log.entity';
import { ServiceIncident } from '../monitoring/entities/service-incident.entity';
import { ServiceHeartbeat } from '../monitoring/entities/service-heartbeat.entity';

export function getDatabaseConfig(config: ConfigService): TypeOrmModuleOptions {
  const databaseUrl = config.get<string>('DATABASE_URL');
  const isProduction = config.get<string>('NODE_ENV') === 'production';

  const shared = {
    type: 'postgres' as const,
    entities: [
      User,
      Doctor,
      Patient,
      RecurringAvailability,
      CustomAvailability,
      Appointment,
      Notification,
      NotificationPreference,
      NotificationDelivery,
      DoctorLeave,
      CheckInRequest,
      Payment,
      Refund,
      WebhookEvent,
      ReminderJob,
      Prescription,
      DoctorVerification,
      AdminAuditLog,
      AppointmentRescheduleRequest,
      Receptionist,
      PatientMedicalHistoryLog,
      SystemActivityLog,
      ServiceIncident,
      ServiceHeartbeat,
    ],
    synchronize: false,
    migrations: [__dirname + '/../migrations/*.{js,ts}'],
    migrationsRun: true,
    logging: false,
    ssl: isProduction ? { rejectUnauthorized: false } : false,
  };

  if (databaseUrl) {
    return {
      ...shared,
      url: databaseUrl,
    };
  }

  return {
    ...shared,
    host: config.get<string>('DB_HOST'),
    port: config.get<number>('DB_PORT'),
    username: config.get<string>('DB_USERNAME'),
    password: config.get<string>('DB_PASSWORD'),
    database: config.get<string>('DB_NAME'),
  };
}
