import { Response } from 'express';
import { AppointmentService } from '../services/appointmentService';
import {
  createAppointmentSchema,
  confirmAppointmentSchema,
  confirmManualDepositSchema,
  rescheduleAppointmentSchema,
  cancelAppointmentSchema,
} from '../validations/appointmentValidation';
import { AuthRequest } from '../middlewares/authMiddleware';
import { config } from '../config/env';

export class AppointmentController {
  static async create(req: AuthRequest, res: Response): Promise<void> {
    try {
      const validated = createAppointmentSchema.parse(req.body);
      const userId = req.user!._id.toString();
      const appointment = await AppointmentService.createAppointment(validated, userId);
      res.status(201).json({ message: 'Solicitud de cita creada exitosamente', appointment });
    } catch (error: any) {
      if (error.name === 'ZodError') {
        res.status(400).json({ error: 'Error de validación', details: error.errors });
        return;
      }
      res.status(400).json({ error: error.message || 'Error al crear solicitud de cita' });
    }
  }

  static async confirmDepositPayPalMock(req: AuthRequest, res: Response): Promise<void> {
    try {
      if (config.env !== 'development') {
        res.status(403).json({ error: 'El endpoint de mock de PayPal solo está disponible en entorno de desarrollo.' });
        return;
      }
      const appointmentId = req.params.id as string;
      const transactionId = req.body.transactionId || `mock_tx_${Date.now()}`;
      const appointment = await AppointmentService.confirmDepositPayPal(appointmentId, transactionId);
      res.json({ message: 'Apartado de PayPal (Mock Dev) confirmado exitosamente', appointment });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error confirmando apartado de PayPal' });
    }
  }

  static async confirmDepositManual(req: AuthRequest, res: Response): Promise<void> {
    try {
      const validated = confirmManualDepositSchema.parse(req.body);
      const appointmentId = req.params.id as string;
      const adminId = req.user!._id.toString();
      const appointment = await AppointmentService.confirmDepositManual(appointmentId, validated, adminId);
      res.json({ message: 'Apartado manual confirmado exitosamente', appointment });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error confirmando apartado manual' });
    }
  }

  static async confirm(req: AuthRequest, res: Response): Promise<void> {
    try {
      const validated = confirmAppointmentSchema.parse(req.body);
      const appointmentId = req.params.id as string;
      const adminId = req.user!._id.toString();
      const appointment = await AppointmentService.confirmAppointment(appointmentId, validated, adminId);
      res.json({ message: 'Cita confirmada y horario asignado exitosamente', appointment });
    } catch (error: any) {
      if (error.name === 'ZodError') {
        res.status(400).json({ error: 'Error de validación', details: error.errors });
        return;
      }
      res.status(400).json({ error: error.message || 'Error al confirmar cita' });
    }
  }

  static async markNoShow(req: AuthRequest, res: Response): Promise<void> {
    try {
      const appointmentId = req.params.id as string;
      const adminId = req.user!._id.toString();
      const appointment = await AppointmentService.markNoShow(appointmentId, adminId);
      res.json({ message: 'Cita marcada como No-Show por ausencia', appointment });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error al marcar No-Show' });
    }
  }

  static async reschedule(req: AuthRequest, res: Response): Promise<void> {
    try {
      const validated = rescheduleAppointmentSchema.parse(req.body);
      const appointmentId = req.params.id as string;
      const userId = req.user!._id.toString();
      const appointment = await AppointmentService.rescheduleAppointment(appointmentId, validated, userId);
      res.json({ message: 'Cita reagendada exitosamente', appointment });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error al reagendar cita' });
    }
  }

  static async cancel(req: AuthRequest, res: Response): Promise<void> {
    try {
      const validated = cancelAppointmentSchema.parse(req.body);
      const appointmentId = req.params.id as string;
      const userId = req.user!._id.toString();
      const appointment = await AppointmentService.cancelAppointment(appointmentId, validated.reason, userId);
      res.json({ message: 'Cita cancelada exitosamente', appointment });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error al cancelar cita' });
    }
  }

  static async getAppointments(req: AuthRequest, res: Response): Promise<void> {
    try {
      const filters = {
        date: req.query.date as string,
        status: req.query.status as string,
      };
      const appointments = await AppointmentService.getAppointments(filters);
      res.json({ appointments });
    } catch (error: any) {
      res.status(500).json({ error: 'Error al obtener listado de citas' });
    }
  }
}
