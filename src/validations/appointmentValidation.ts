import { z } from 'zod';

export const createAppointmentSchema = z
  .object({
    services: z.array(z.string()).optional().default([]),
    suggestedServiceText: z.string().trim().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD'),
    guestName: z.string().trim().optional(),
    guestPhone: z
      .string()
      .trim()
      .regex(/^\+\d{10,15}$/, 'El teléfono del invitado debe ser formato E.164 (+521XXXXXXXXXX)')
      .optional(),
    notes: z.string().trim().optional(),
  })
  .refine((data) => (data.services && data.services.length > 0) || !!data.suggestedServiceText, {
    message: 'Debes seleccionar al menos un servicio o proporcionar un texto con tu sugerencia de servicio.',
  });

export const confirmAppointmentSchema = z.object({
  time: z.string().regex(/^\d{2}:\d{2}$/, 'La hora debe tener formato HH:mm (ej. 14:00)'),
  services: z.array(z.string()).optional(), // Permite reemplazar servicio sugerido por un servicio real
});

export const confirmManualDepositSchema = z.object({
  proofUrl: z.string().trim().optional(),
});

export const rescheduleAppointmentSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'La hora debe tener formato HH:mm').optional(),
});

export const cancelAppointmentSchema = z.object({
  reason: z.string().trim().optional().default('Cancelado por cliente/staff'),
});

export type CreateAppointmentDTO = z.infer<typeof createAppointmentSchema>;
export type ConfirmAppointmentDTO = z.infer<typeof confirmAppointmentSchema>;
export type ConfirmManualDepositDTO = z.infer<typeof confirmManualDepositSchema>;
export type RescheduleAppointmentDTO = z.infer<typeof rescheduleAppointmentSchema>;
export type CancelAppointmentDTO = z.infer<typeof cancelAppointmentSchema>;
