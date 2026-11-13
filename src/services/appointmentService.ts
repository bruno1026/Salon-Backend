import { Appointment, IAppointment } from '../models/Appointment';
import { Service } from '../models/Service';
import { Business } from '../models/Business';
import { depositTimeoutQueue, reminderQueue } from '../jobs/appointmentQueue';
import { AppointmentEvents } from '../sockets/appointmentEvents';
import { AuditService } from './auditService';
import { WhatsAppService } from './whatsappService';
import { CreateAppointmentDTO, ConfirmAppointmentDTO, ConfirmManualDepositDTO, RescheduleAppointmentDTO } from '../validations/appointmentValidation';
import { Types } from 'mongoose';

export class AppointmentService {
  /**
   * Convierte una hora en formato "HH:mm" a minutos desde medianoche (ej. "14:30" -> 870)
   */
  private static timeToMinutes(timeStr: string): number {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  }

  /**
   * Solicitud inicial de cita por el cliente (status: 'pending', time: null)
   */
  static async createAppointment(dto: CreateAppointmentDTO, userId: string): Promise<IAppointment> {
    const targetDate = new Date(dto.date);

    // Calcular duración total basada en los servicios seleccionados
    let totalDuration = 30; // Duración base por defecto si es servicio sugerido
    if (dto.services && dto.services.length > 0) {
      const selectedServices = await Service.find({ _id: { $in: dto.services } });
      totalDuration = selectedServices.reduce((sum, s) => sum + (s.durationMinutes || 30), 0);
    }

    // Obtener monto de apartado de la config del negocio
    let depositAmount = 100;
    const biz = await Business.findOne();
    if (biz?.config?.depositAmount) {
      depositAmount = biz.config.depositAmount;
    }

    const depositExpiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutos

    const appointment = await Appointment.create({
      user: new Types.ObjectId(userId),
      guestName: dto.guestName,
      guestPhone: dto.guestPhone,
      services: dto.services?.map((id) => new Types.ObjectId(id)) || [],
      suggestedServiceText: dto.suggestedServiceText,
      date: targetDate,
      time: null,
      totalDuration,
      status: 'pending',
      depositAmount,
      depositConfirmed: false,
      depositExpiresAt,
      notes: dto.notes,
    });

    // Programar job en BullMQ para autocancelación en 15 minutos (Ventana 1)
    await depositTimeoutQueue.add(
      'deposit-timeout-job',
      { appointmentId: appointment._id.toString() },
      { delay: 15 * 60 * 1000, jobId: `deposit-timeout-${appointment._id.toString()}` }
    );

    // Notificar por WhatsApp al SuperAdmin sobre nueva solicitud
    const superadminPhone = biz?.whatsappNumber || '+5215500000000';
    await WhatsAppService.sendMessage(
      superadminPhone,
      `Nueva solicitud de cita para el día ${dto.date}. Requiere apartado de $${depositAmount}.`
    );

    // Emitir Socket.io y AuditLog
    AppointmentEvents.notifyCreated(appointment);
    await AuditService.record({
      userId,
      action: 'appointment_created',
      module: 'appointments',
      severity: 'info',
      metadata: { appointmentId: appointment._id.toString(), date: dto.date, depositAmount },
    });

    return appointment;
  }

  /**
   * Confirmación de apartado vía Webhook de PayPal (o Mock de Desarrollo)
   */
  static async confirmDepositPayPal(appointmentId: string, transactionId: string): Promise<IAppointment> {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) throw new Error('Cita no encontrada');

    appointment.depositMethod = 'paypal';
    appointment.depositConfirmed = true;
    appointment.depositProofUrl = `paypal_tx_${transactionId}`;
    await appointment.save();

    AppointmentEvents.notifyUpdated(appointment);
    await AuditService.record({
      userId: appointment.user._id.toString(),
      action: 'appointment_confirmed',
      module: 'appointments',
      severity: 'success',
      metadata: { method: 'paypal', transactionId, appointmentId },
    });

    return appointment;
  }

  /**
   * Confirmación manual de apartado por el staff
   */
  static async confirmDepositManual(appointmentId: string, dto: ConfirmManualDepositDTO, adminId: string): Promise<IAppointment> {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) throw new Error('Cita no encontrada');

    appointment.depositMethod = 'manual_transfer';
    appointment.depositConfirmed = true;
    if (dto.proofUrl) appointment.depositProofUrl = dto.proofUrl;
    await appointment.save();

    AppointmentEvents.notifyUpdated(appointment);
    await AuditService.record({
      userId: adminId,
      action: 'appointment_confirmed',
      module: 'appointments',
      severity: 'success',
      metadata: { method: 'manual_transfer', appointmentId },
    });

    return appointment;
  }

  /**
   * Confirmación final con asignación de hora y VALIDACIÓN DE TRASLAPE
   */
  static async confirmAppointment(appointmentId: string, dto: ConfirmAppointmentDTO, adminId: string): Promise<IAppointment> {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) throw new Error('Cita no encontrada');

    // 1. Si se proporcionan servicios reales de reemplazo, actualizar duración total
    if (dto.services && dto.services.length > 0) {
      const selectedServices = await Service.find({ _id: { $in: dto.services } });
      appointment.services = dto.services.map((id) => new Types.ObjectId(id));
      appointment.totalDuration = selectedServices.reduce((sum, s) => sum + (s.durationMinutes || 30), 0);
    }

    const proposedStartMinutes = this.timeToMinutes(dto.time);
    const proposedEndMinutes = proposedStartMinutes + appointment.totalDuration;

    // 2. Validar Horarios de Atención del Negocio (Business.config.businessHours)
    const biz = await Business.findOne();
    const businessHours = biz?.config?.businessHours || { start: '09:00', end: '19:00', slotMinutes: 30 };
    const bizStartMinutes = this.timeToMinutes(businessHours.start);
    const bizEndMinutes = this.timeToMinutes(businessHours.end);

    if (proposedStartMinutes < bizStartMinutes || proposedEndMinutes > bizEndMinutes) {
      throw new Error(
        `El horario seleccionado (${dto.time} a ${appointment.totalDuration} min) está fuera del horario laboral (${businessHours.start} - ${businessHours.end}).`
      );
    }

    // 3. VALIDACIÓN DE TRASLAPE EN LA CAPA DE SERVICIO
    // Consultar citas confirmadas en la misma fecha (excluyendo la cita actual)
    const existingAppointments = await Appointment.find({
      _id: { $ne: appointment._id },
      date: appointment.date,
      status: { $in: ['confirmed', 'reminded'] },
      time: { $ne: null },
    });

    for (const existing of existingAppointments) {
      if (!existing.time) continue;
      const existingStart = this.timeToMinutes(existing.time);
      const existingEnd = existingStart + (existing.totalDuration || 30);

      // Condición de traslape: (StartA < EndB) AND (EndA > StartB)
      if (proposedStartMinutes < existingEnd && proposedEndMinutes > existingStart) {
        throw new Error(
          `Conflicto de horario: El horario solicitado (${dto.time} - ${proposedEndMinutes}m) se traslapa con una cita confirmada de ${existing.time} a ${existingEnd}m.`
        );
      }
    }

    // 4. Asignar hora y estado
    appointment.time = dto.time;
    appointment.status = 'confirmed';
    appointment.confirmedBy = new Types.ObjectId(adminId);
    await appointment.save();

    // 5. Cancelar job de timeout de 15 minutos en BullMQ
    try {
      const timeoutJob = await depositTimeoutQueue.getJob(`deposit-timeout-${appointment._id.toString()}`);
      if (timeoutJob) await timeoutJob.remove();
    } catch (e) {
      // Ignorar si el job ya expiró o fue removido
    }

    // 6. Programar jobs de recordatorio en BullMQ (24h y 1h antes)
    const appointmentDateTime = new Date(appointment.date);
    const [h, m] = dto.time.split(':').map(Number);
    appointmentDateTime.setHours(h, m, 0, 0);

    const now = Date.now();
    const delay24h = appointmentDateTime.getTime() - 24 * 60 * 60 * 1000 - now;
    const delay1h = appointmentDateTime.getTime() - 60 * 60 * 1000 - now;

    if (delay24h > 0) {
      await reminderQueue.add(
        'reminder-job-24h',
        { appointmentId: appointment._id.toString(), reminderType: '24h' },
        { delay: delay24h, jobId: `reminder-24h-${appointment._id.toString()}` }
      );
    }

    if (delay1h > 0) {
      await reminderQueue.add(
        'reminder-job-1h',
        { appointmentId: appointment._id.toString(), reminderType: '1h' },
        { delay: delay1h, jobId: `reminder-1h-${appointment._id.toString()}` }
      );
    }

    AppointmentEvents.notifyConfirmed(appointment);
    await AuditService.record({
      userId: adminId,
      action: 'appointment_confirmed',
      module: 'appointments',
      severity: 'success',
      metadata: { appointmentId: appointment._id.toString(), time: dto.time, totalDuration: appointment.totalDuration },
    });

    return appointment;
  }

  /**
   * Marcar No-Show (Ventana 2 - 15 min post-hora-de-cita)
   */
  static async markNoShow(appointmentId: string, adminId: string): Promise<IAppointment> {
    const appointment = await Appointment.findById(appointmentId).populate('user');
    if (!appointment) throw new Error('Cita no encontrada');

    appointment.status = 'cancelled_noshow';
    await appointment.save();

    const recipientPhone = appointment.guestPhone || (appointment.user as any)?.phone;
    if (recipientPhone) {
      await WhatsAppService.sendMessage(
        recipientPhone,
        `Tu cita ha sido marcada como cancelada por inasistencia (No-Show). Por favor ponte en contacto para reagendar.`
      );
    }

    AppointmentEvents.notifyUpdated(appointment);
    await AuditService.record({
      userId: adminId,
      action: 'appointment_cancelled',
      module: 'appointments',
      severity: 'warning',
      metadata: { reason: 'no_show', appointmentId },
    });

    return appointment;
  }

  /**
   * Reagendar cita a una nueva fecha/hora (valida traslapes y recalcula jobs de BullMQ)
   */
  static async rescheduleAppointment(appointmentId: string, dto: RescheduleAppointmentDTO, userId: string): Promise<IAppointment> {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) throw new Error('Cita no encontrada');

    const newDate = new Date(dto.date);
    const newTime = dto.time || appointment.time;

    // 1. Si la cita ya está confirmada y se proporciona una hora, validar traslapes en la nueva fecha/hora
    if (newTime && appointment.status === 'confirmed') {
      const proposedStartMinutes = this.timeToMinutes(newTime);
      const proposedEndMinutes = proposedStartMinutes + (appointment.totalDuration || 30);

      const existingAppointments = await Appointment.find({
        _id: { $ne: appointment._id },
        date: newDate,
        status: { $in: ['confirmed', 'reminded'] },
        time: { $ne: null },
      });

      for (const existing of existingAppointments) {
        if (!existing.time) continue;
        const existingStart = this.timeToMinutes(existing.time);
        const existingEnd = existingStart + (existing.totalDuration || 30);

        if (proposedStartMinutes < existingEnd && proposedEndMinutes > existingStart) {
          throw new Error(
            `Conflicto de horario al reagendar: El horario ${newTime} se traslapa con una cita confirmada en la fecha ${dto.date}.`
          );
        }
      }
    }

    // 2. Remover jobs de recordatorio viejos en BullMQ
    try {
      const old24h = await reminderQueue.getJob(`reminder-24h-${appointment._id.toString()}`);
      if (old24h) await old24h.remove();
      const old1h = await reminderQueue.getJob(`reminder-1h-${appointment._id.toString()}`);
      if (old1h) await old1h.remove();
    } catch (e) {
      // Ignorar si no existían
    }

    // 3. Actualizar fecha y hora
    appointment.date = newDate;
    if (dto.time) {
      appointment.time = dto.time;
    } else if (!appointment.time) {
      appointment.status = 'pending';
    }

    await appointment.save();

    // 4. Si la cita tiene hora y está confirmada, encolar los NUEVOS jobs con delay recalculado
    if (appointment.time && appointment.status === 'confirmed') {
      const appointmentDateTime = new Date(appointment.date);
      const [h, m] = appointment.time.split(':').map(Number);
      appointmentDateTime.setHours(h, m, 0, 0);

      const now = Date.now();
      const delay24h = appointmentDateTime.getTime() - 24 * 60 * 60 * 1000 - now;
      const delay1h = appointmentDateTime.getTime() - 60 * 60 * 1000 - now;

      if (delay24h > 0) {
        await reminderQueue.add(
          'reminder-job-24h',
          { appointmentId: appointment._id.toString(), reminderType: '24h' },
          { delay: delay24h, jobId: `reminder-24h-${appointment._id.toString()}` }
        );
      }

      if (delay1h > 0) {
        await reminderQueue.add(
          'reminder-job-1h',
          { appointmentId: appointment._id.toString(), reminderType: '1h' },
          { delay: delay1h, jobId: `reminder-1h-${appointment._id.toString()}` }
        );
      }
    }

    AppointmentEvents.notifyUpdated(appointment);
    await AuditService.record({
      userId,
      action: 'appointment_assigned',
      module: 'appointments',
      severity: 'info',
      metadata: { newDate: dto.date, newTime: dto.time, appointmentId },
    });

    return appointment;
  }

  /**
   * Cancelación manual de cita (remueve jobs de recordatorio pendientes en BullMQ)
   */
  static async cancelAppointment(appointmentId: string, reason: string, userId: string): Promise<IAppointment> {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) throw new Error('Cita no encontrada');

    appointment.status = 'cancelled_admin';
    await appointment.save();

    // Cancelar jobs de recordatorio pendientes en BullMQ
    try {
      const job24h = await reminderQueue.getJob(`reminder-24h-${appointment._id.toString()}`);
      if (job24h) await job24h.remove();
      const job1h = await reminderQueue.getJob(`reminder-1h-${appointment._id.toString()}`);
      if (job1h) await job1h.remove();
    } catch (e) {
      // Ignorar si no existían o fueron removidos
    }

    AppointmentEvents.notifyCancelled(appointment, reason);
    await AuditService.record({
      userId,
      action: 'appointment_cancelled',
      module: 'appointments',
      severity: 'warning',
      metadata: { reason, appointmentId },
    });

    return appointment;
  }

  /**
   * Obtener listado de citas para el calendario
   */
  static async getAppointments(filters: { date?: string; status?: string }): Promise<IAppointment[]> {
    const query: any = {};
    if (filters.date) query.date = new Date(filters.date);
    if (filters.status) query.status = filters.status;

    return Appointment.find(query).populate('user').populate('services');
  }
}
