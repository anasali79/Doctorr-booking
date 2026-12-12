import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { DoctorModule } from './doctor/doctor.module';
import { PatientModule } from './patient/patient.module';
import { AppointmentModule } from './appointment/appointment.module';
import { NotificationModule } from './notification/notification.module';
import { CheckInModule } from './check-in/check-in.module';
import { getDatabaseConfig } from './config/database.config';
import { SocketsModule } from './sockets/sockets.module';
import { ReminderModule } from './reminder/reminder.module';
import { PaymentModule } from './payment/payment.module';
import { PrescriptionModule } from './prescription/prescription.module';
import { AdminModule } from './admin/admin.module';
import { AiModule } from './ai/ai.module';
import { ReceptionistModule } from './receptionist/receptionist.module';
import { MonitoringModule } from './monitoring/monitoring.module';

@Module({
  controllers: [AppController],
  imports: [
    // Enable NestJS schedule functionality
    ScheduleModule.forRoot(),
    // Load .env globally
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    // Connect to PostgreSQL via TypeORM
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => getDatabaseConfig(config),
    }),
    AuthModule,
    UsersModule,
    ReceptionistModule,
    DoctorModule,
    PatientModule,
    AppointmentModule,
    NotificationModule,
    CheckInModule,
    SocketsModule,
    ReminderModule,
    PaymentModule,
    PrescriptionModule,
    AdminModule,
    AiModule,
    MonitoringModule,
  ],
})
export class AppModule {}
