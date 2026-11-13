import { Worker, Job } from 'bullmq';
import { redis } from '../config/redis';
import { Appointment } from '../models/Appointment';
import { WhatsAppService } from '../services/whatsappService';
import { AuditService } from '../services/auditService';
import { io } from '../index';
import { logger } from '../config/logger';

export const depositTimeoutWorker = new Worker(
  'deposit-timeout-queue',
  async (job: Job) => {
    const { appointmentId } = job.data;
    logger.info(`[BullMQ DepositTimeoutWorker] Procesando expiración de apartado para cita: ${appointmentId}`);

    const appointment = await Appointment.findById(appointmentId).populate('user');
    if (!appointment) return;

    // Si pasaron 15 min y el apartado no se ha confirmado
    if (!appointment.depositConfirmed && appointment.status === 'pending') {
      appointment.status = 'cancelled_admin';
      await appointment.save();

      const recipientPhone = appointment.guestPhone || (appointment.user as any)?.phone;
      if (recipientPhone) {
        await WhatsAppService.sendMessage(
          recipientPhone,
          `Tu apartado de cita para el día ${appointment.date.toISOString().split('T')[0]} no fue confirmado en los 15 minutos asignados. La solicitud ha expirado. Por favor reagenda.`
        );
      }

      // Emitir evento Socket.io
      io.emit('appointment:updated', { appointmentId, status: 'cancelled_admin' });

      await AuditService.record({
        userId: appointment.user._id.toString(),
        action: 'appointment_cancelled',
        module: 'appointments',
        severity: 'warning',
        metadata: { reason: 'deposit_timeout_15min', appointmentId },
      });

      logger.info(`[BullMQ DepositTimeoutWorker] Cita ${appointmentId} autocancelada por expiración de 15 min.`);
    }
  },
  { connection: redis }
);
