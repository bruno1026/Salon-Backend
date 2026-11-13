import { io } from '../index';
import { IAppointment } from '../models/Appointment';

export class AppointmentEvents {
  static notifyCreated(appointment: IAppointment): void {
    io.emit('appointment:created', {
      appointmentId: appointment._id.toString(),
      user: appointment.user,
      date: appointment.date,
      status: appointment.status,
      suggestedServiceText: appointment.suggestedServiceText,
    });
  }

  static notifyConfirmed(appointment: IAppointment): void {
    io.emit('appointment:confirmed', {
      appointmentId: appointment._id.toString(),
      date: appointment.date,
      time: appointment.time,
      totalDuration: appointment.totalDuration,
      status: appointment.status,
    });
  }

  static notifyUpdated(appointment: IAppointment): void {
    io.emit('appointment:updated', {
      appointmentId: appointment._id.toString(),
      status: appointment.status,
      time: appointment.time,
      date: appointment.date,
    });
  }

  static notifyCancelled(appointment: IAppointment, reason?: string): void {
    io.emit('appointment:cancelled', {
      appointmentId: appointment._id.toString(),
      status: appointment.status,
      reason,
    });
  }
}
