import { Worker, Job } from 'bullmq';
import { redis } from '../config/redis';
import { Appointment } from '../models/Appointment';
import { WhatsAppService } from '../services/whatsappService';
import { AuditService } from '../services/auditService';
import { io } from '../index';
import { logger } from '../config/logger';

export const reminderWorker = new Worker(
  'reminder-queue',
  async (job: Job) => {
    const { appointmentId, reminderType } = job.data; // reminderType: '24h' | '1h'
    logger.info(`[BullMQ ReminderWorker] Procesando recordatorio ${reminderType} para cita: ${appointmentId}`);

    const appointment = await Appointment.findById(appointmentId).populate('user');
    if (!appointment || appointment.status === 'cancelled_admin' || appointment.status === 'cancelled_noshow') {
      return;
    }

    // Regla confirmada: si guestPhone existe, los recordatorios van ahí; si no, al usuario creador
    const recipientPhone = appointment.guestPhone || (appointment.user as any)?.phone;
    const clientName = appointment.guestName || (appointment.user as any)?.name || 'Cliente';

    if (recipientPhone) {
      const timeStr = appointment.time || 'hora acordada';
      const msg =
        reminderType === '24h'
          ? `Hola ${clientName}, te recordamos tu cita en AppSalon mañana a las ${timeStr}.`
          : `Hola ${clientName}, tu cita en AppSalon es en 1 hora (a las ${timeStr}). ¡Te esperamos!`;

      await WhatsAppService.sendMessage(recipientPhone, msg);
    }

    appointment.status = 'reminded';
    await appointment.save();

    io.emit('appointment:updated', { appointmentId, status: 'reminded' });

    await AuditService.record({
      userId: appointment.user._id.toString(),
      action: 'appointment_confirmed',
      module: 'appointments',
      severity: 'info',
      metadata: { reminderType, appointmentId },
    });
  },
  { connection: redis }
);
