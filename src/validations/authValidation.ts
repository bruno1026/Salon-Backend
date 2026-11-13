import { z } from 'zod';

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres')
    .max(50, 'El nombre no puede exceder 50 caracteres')
    .regex(/^[a-zA-ZÀ-ÿñÑ\s]{2,50}$/, 'El nombre solo puede contener letras y espacios'),
  email: z.string().trim().email('Email inválido').toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(/^\+\d{10,15}$/, 'El teléfono debe tener formato E.164 (ej. +521XXXXXXXXXX)'),
  password: z
    .string()
    .min(10, 'La contraseña debe tener al menos 10 caracteres')
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{10,}$/,
      'La contraseña debe contener al menos 1 mayúscula, 1 minúscula, 1 número y 1 símbolo'
    ),
  role: z.enum(['superadmin', 'admin', 'user']).optional().default('user'),
}).strict();

export const verifyAccountSchema = z.object({
  phone: z.string().trim().regex(/^\+\d{10,15}$/, 'Teléfono en formato E.164 requerido'),
  otp: z.string().regex(/^\d{6}$/, 'El OTP debe ser de 6 dígitos'),
}).strict();

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Email o teléfono requerido'),
  password: z.string().min(1, 'Contraseña requerida'),
}).strict();

export const verify2FASchema = z.object({
  tempToken: z.string().min(1, 'Token temporal requerido'),
  otp: z.string().regex(/^\d{6}$/, 'El OTP debe ser de 6 dígitos'),
}).strict();

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(3, 'Email o teléfono requerido'),
  channel: z.enum(['whatsapp', 'email']).default('whatsapp'),
}).strict();

export const resetPasswordSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, 'El OTP debe ser de 6 dígitos'),
  newPassword: z
    .string()
    .min(10, 'La contraseña debe tener al menos 10 caracteres')
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{10,}$/,
      'La contraseña debe contener al menos 1 mayúscula, 1 minúscula, 1 número y 1 símbolo'
    ),
}).strict();

export type RegisterDTO = z.infer<typeof registerSchema>;
export type VerifyAccountDTO = z.infer<typeof verifyAccountSchema>;
export type LoginDTO = z.infer<typeof loginSchema>;
export type Verify2FADTO = z.infer<typeof verify2FASchema>;
export type ForgotPasswordDTO = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordDTO = z.infer<typeof resetPasswordSchema>;
