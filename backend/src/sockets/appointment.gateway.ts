import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { Server, Socket } from 'socket.io';
import { AppointmentEventPayload } from './dto/appointment-event.payload';
import { Doctor } from '../doctor/entities/doctor.entity';
import { Patient } from '../patient/entities/patient.entity';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Extract the value of a named cookie from a raw Cookie header string. */
function extractCookieValue(
  cookieHeader: string | undefined,
  name: string,
): string | null {
  if (!cookieHeader) return null;
  const match = cookieHeader
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : null;
}

// ─── Socket Event Names ───────────────────────────────────────────────────────

export const SOCKET_EVENTS = {
  BOOKED: 'appointment.booked',
  RESCHEDULED: 'appointment.rescheduled',
  CHECKED_IN: 'appointment.checked_in',
  CONSULTATION_STARTED: 'appointment.consultation_started',
  COMPLETED: 'appointment.completed',
  CANCELLED: 'appointment.cancelled',
  NO_SHOW: 'appointment.no_show',
  CHECK_IN_REQUEST: 'check_in.request',
  CHECK_IN_REQUEST_RESPONDED: 'check_in.request_responded',
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

// ─── Room name builders ───────────────────────────────────────────────────────

export const buildDoctorRoom = (doctorId: string) => `doctor:${doctorId}`;
export const buildPatientRoom = (patientId: string) => `patient:${patientId}`;
export const ADMIN_MONITOR_ROOM = 'admin:monitor';

// ─── Gateway ──────────────────────────────────────────────────────────────────

/**
 * AppointmentGateway
 *
 * Namespace : /appointments
 * Transport : websocket
 *
 * Connection flow:
 *   1. Client connects → gateway verifies JWT from "token" cookie.
 *      Invalid JWT → immediate disconnect.
 *   2. Client emits "join_room" with { room: "doctor:uuid" | "patient:uuid" }.
 *      Gateway validates the room prefix matches the authenticated user's role.
 *   3. Services call emitAppointmentEvent() which broadcasts ONLY to the
 *      affected doctor room and patient room — never to all sockets.
 */
@WebSocketGateway({
  namespace: '/appointments',
  cors: {
    origin: true,
    credentials: true,
  },
  transports: ['websocket', 'polling'],
})
export class AppointmentGateway
  implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  private readonly server: Server;

  private readonly logger = new Logger(AppointmentGateway.name);
  private connectedSockets = new Set<string>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly dataSource?: DataSource,
  ) { }

  // ─── Connection Lifecycle ──────────────────────────────────────────────────

  /**
   * Runs on every new socket connection.
   * Validates JWT from the "token" cookie; disconnects if invalid.
   */
  handleConnection(client: Socket): void {
    try {
      // P0-4: Accept token from cookie, handshake.auth.token, or Authorization header
      const cookieHeader = client.handshake.headers.cookie;
      const authHeader = client.handshake.headers.authorization;
      const token =
        extractCookieValue(cookieHeader, 'token') ??
        extractCookieValue(cookieHeader, 'jwt') ??
        extractCookieValue(cookieHeader, 'access_token') ??
        (client.handshake.auth as any)?.token ??
        (client.handshake.query as any)?.token ??
        (authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null) ??
        null;

      if (!token) {
        this.logger.warn(
          `[Connect] Rejected unauthenticated socket ${client.id} — no token found`,
        );
        client.disconnect();
        return;
      }

      const secret = this.configService.get<string>('JWT_SECRET') as string;
      const payload = this.jwtService.verify<{
        sub: string;
        email: string;
        role: string;
      }>(token, { secret });

      // Attach decoded user info to the socket for later use in handleJoinRoom
      client.data.userId = payload.sub;
      client.data.role = payload.role;
      client.data.email = payload.email;
      this.connectedSockets.add(client.id);

      this.logger.log(
        `[Connect] Socket ${client.id} authenticated — user ${payload.sub} (${payload.role})`,
      );
    } catch (err: any) {
      this.logger.warn(
        `[Connect] Rejected socket ${client.id} — invalid JWT: ${err.message}`,
      );
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket): void {
    this.connectedSockets.delete(client.id);
    this.logger.log(
      `[Disconnect] Socket ${client.id} disconnected — user ${client.data?.userId ?? 'unknown'}`,
    );
  }

  // ─── Room Management ───────────────────────────────────────────────────────


  @SubscribeMessage('join_room')
  async handleJoinRoom(
    @MessageBody() data: { room: string },
    @ConnectedSocket() client: Socket,
  ): Promise<{ success: boolean; message: string }> {
    const { room } = data;
    const { role, userId } = client.data as { role: string; userId: string };

    if (!room || typeof room !== 'string') {
      return { success: false, message: 'Invalid room name' };
    }

    const isDoctor = role === 'DOCTOR';
    const isPatient = role === 'PATIENT';
    const isAdmin = role === 'ADMIN';

    const wantsDoctorRoom = room.startsWith('doctor:');
    const wantsPatientRoom = room.startsWith('patient:');
    const wantsAdminMonitorRoom = room === ADMIN_MONITOR_ROOM;

    if (!wantsDoctorRoom && !wantsPatientRoom && !wantsAdminMonitorRoom) {
      return { success: false, message: 'Unknown room format' };
    }

    if (isAdmin) {
      void client.join(room);
      return { success: true, message: `Admin joined room ${room}` };
    }

    if (wantsAdminMonitorRoom) {
      return { success: false, message: 'Unauthorized: Admin role required' };
    }

    if (isDoctor) {
      if (!wantsDoctorRoom) {
        return { success: false, message: 'Doctors may only join doctor rooms' };
      }
      const targetDoctorId = room.slice('doctor:'.length);
      if (this.dataSource) {
        const doctor = await this.dataSource.getRepository(Doctor).findOne({
          where: { userId },
          select: { id: true },
        });
        if (!doctor || doctor.id !== targetDoctorId) {
          return { success: false, message: 'Unauthorized: You can only subscribe to your own doctor room' };
        }
      }
    } else if (isPatient) {
      if (!wantsPatientRoom) {
        return { success: false, message: 'Patients may only join patient rooms' };
      }
      const targetPatientId = room.slice('patient:'.length);
      if (this.dataSource) {
        const patient = await this.dataSource.getRepository(Patient).findOne({
          where: { userId },
          select: { id: true },
        });
        if (!patient || patient.id !== targetPatientId) {
          return { success: false, message: 'Unauthorized: You can only subscribe to your own patient room' };
        }
      }
    }

    void client.join(room);
    this.logger.log(
      `[JoinRoom] Socket ${client.id} (${role}) joined verified room "${room}"`,
    );
    return { success: true, message: `Joined room ${room}` };
  }

  // ─── Broadcast Helper ──────────────────────────────────────────────────────

  emitAppointmentEvent(
    event: SocketEventName,
    payload: AppointmentEventPayload,
  ): void {
    if (!this.server) return;

    const doctorRoom = buildDoctorRoom(payload.doctorId);
    const patientRoom = buildPatientRoom(payload.patientId);
    this.logger.log(
      `[Emit] ${event} → rooms [${doctorRoom}, ${patientRoom}] ` +
      `| appointmentId=${payload.appointmentId} status=${payload.status}`,
    );

    // ── Targeted broadcast (never io.emit) ───────────────────────────────────
    this.server.to(doctorRoom).emit(event, payload);
    this.server.to(patientRoom).emit(event, payload);
  }

  emitQueueUpdated(doctorId: string, payload: any): void {
    if (!this.server) return;
    const doctorRoom = buildDoctorRoom(doctorId);
    this.logger.log(`[Emit] queue.updated → room [${doctorRoom}]`);
    this.server.to(doctorRoom).emit('queue.updated', payload);
  }

  emitDoctorStatusBoard(doctorId: string, payload: any): void {
    if (!this.server) return;
    const doctorRoom = buildDoctorRoom(doctorId);
    this.logger.log(`[Emit] doctor.status.board → room [${doctorRoom}]`);
    this.server.to(doctorRoom).emit('doctor.status.board', payload);
  }

  emitQueuePositionUpdated(patientId: string, payload: any): void {
    if (!this.server) return;
    const patientRoom = buildPatientRoom(patientId);
    this.logger.log(`[Emit] queue.position.updated → room [${patientRoom}]`);
    this.server.to(patientRoom).emit('queue.position.updated', payload);
  }

  emitCheckInRequest(
    patientId: string,
    payload: {
      requestId: string;
      appointmentId: string;
      title: string;
      message: string;
      expiresAt: string;
      doctorName?: string;
      appointmentTime?: string;
    },
  ): void {
    if (!this.server) return;
    const patientRoom = buildPatientRoom(patientId);
    this.logger.log(`[Emit] check_in.request → room [${patientRoom}]`);
    this.server.to(patientRoom).emit(SOCKET_EVENTS.CHECK_IN_REQUEST, payload);
  }

  // ─── Admin Live Monitoring Broadcasts ──────────────────────────────────────

  emitMonitorEvent(payload: any): void {
    if (!this.server) return;
    this.server.to(ADMIN_MONITOR_ROOM).emit('monitor.event', payload);
  }

  emitMonitorServiceStatus(payload: any): void {
    if (!this.server) return;
    this.server.to(ADMIN_MONITOR_ROOM).emit('monitor.service_status', payload);
  }

  getConnectionStats() {
    return {
      namespace: '/appointments',
      activeConnections: this.connectedSockets.size,
    };
  }
}
