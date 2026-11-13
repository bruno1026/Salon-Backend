import { Request, Response } from 'express';
import { AuthService } from '../services/authService';
import {
  registerSchema,
  verifyAccountSchema,
  loginSchema,
  verify2FASchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../validations/authValidation';
import { AuthRequest } from '../middlewares/authMiddleware';
import { config } from '../config/env';

export class AuthController {
  static async register(req: Request, res: Response): Promise<void> {
    try {
      const validatedData = registerSchema.parse(req.body);
      const { user, requireVerification } = await AuthService.register(validatedData);
      const userObj = user.toObject();
      delete (userObj as any).password;

      res.status(201).json({
        message: requireVerification
          ? 'Usuario registrado. Se ha enviado un código OTP a tu WhatsApp para verificar tu cuenta.'
          : 'Usuario registrado exitosamente',
        requireVerification,
        user: userObj,
      });
    } catch (error: any) {
      if (error.name === 'ZodError') {
        res.status(400).json({ error: 'Error de validación', details: error.errors });
        return;
      }
      res.status(400).json({ error: error.message || 'Error al registrar usuario' });
    }
  }

  static async verifyAccount(req: Request, res: Response): Promise<void> {
    try {
      const validatedData = verifyAccountSchema.parse(req.body);
      const result = await AuthService.verifyAccount(validatedData);
      res.json(result);
    } catch (error: any) {
      if (error.name === 'ZodError') {
        res.status(400).json({ error: 'Error de validación', details: error.errors });
        return;
      }
      res.status(400).json({ error: error.message || 'Error al verificar cuenta' });
    }
  }

  static async login(req: Request, res: Response): Promise<void> {
    try {
      const validatedData = loginSchema.parse(req.body);
      const result = await AuthService.login(validatedData);

      if (result.require2FA) {
        res.json({
          message: 'Se requiere verificación 2FA por WhatsApp',
          require2FA: true,
          tempToken: result.tempToken,
        });
        return;
      }

      // Si es Admin/SuperAdmin y entrega tokens directamente:
      if (result.refreshToken) {
        res.cookie('refreshToken', result.refreshToken, {
          httpOnly: true,
          secure: config.env !== 'development',
          sameSite: 'strict',
          maxAge: 7 * 24 * 60 * 60 * 1000, // 7 días
        });
      }

      res.json({
        message: 'Inicio de sesión exitoso',
        require2FA: false,
        user: result.user,
        accessToken: result.accessToken,
      });
    } catch (error: any) {
      if (error.name === 'ZodError') {
        res.status(400).json({ error: 'Error de validación', details: error.errors });
        return;
      }
      res.status(401).json({ error: error.message || 'Error en inicio de sesión' });
    }
  }

  static async verify2FA(req: Request, res: Response): Promise<void> {
    try {
      const validatedData = verify2FASchema.parse(req.body);
      const result = await AuthService.verify2FA(validatedData);

      if (result.refreshToken) {
        res.cookie('refreshToken', result.refreshToken, {
          httpOnly: true,
          secure: config.env !== 'development',
          sameSite: 'strict',
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
      }

      res.json({
        message: 'Verificación 2FA exitosa',
        user: result.user,
        accessToken: result.accessToken,
      });
    } catch (error: any) {
      if (error.name === 'ZodError') {
        res.status(400).json({ error: 'Error de validación', details: error.errors });
        return;
      }
      res.status(400).json({ error: error.message || 'Error en verificación 2FA' });
    }
  }

  static async refresh(req: Request, res: Response): Promise<void> {
    try {
      const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;
      if (!refreshToken) {
        res.status(401).json({ error: 'Refresh token no proporcionado' });
        return;
      }

      const result = await AuthService.refreshAccessToken(refreshToken);
      res.json({ accessToken: result.accessToken });
    } catch (error: any) {
      res.status(401).json({ error: error.message || 'No autorizado' });
    }
  }

  static async forgotPassword(req: Request, res: Response): Promise<void> {
    try {
      const validatedData = forgotPasswordSchema.parse(req.body);
      const result = await AuthService.requestPasswordReset(validatedData);
      res.json(result);
    } catch (error: any) {
      if (error.name === 'ZodError') {
        res.status(400).json({ error: 'Error de validación', details: error.errors });
        return;
      }
      res.status(400).json({ error: error.message || 'Error al solicitar código' });
    }
  }

  static async resetPassword(req: Request, res: Response): Promise<void> {
    try {
      const validatedData = resetPasswordSchema.parse(req.body);
      const result = await AuthService.confirmPasswordReset(validatedData);
      res.clearCookie('refreshToken');
      res.json(result);
    } catch (error: any) {
      if (error.name === 'ZodError') {
        res.status(400).json({ error: 'Error de validación', details: error.errors });
        return;
      }
      res.status(400).json({ error: error.message || 'Error al restablecer contraseña' });
    }
  }

  static async logout(req: AuthRequest, res: Response): Promise<void> {
    try {
      const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;
      const userId = req.user!._id.toString();

      if (refreshToken) {
        await AuthService.logout(userId, refreshToken);
      }

      res.clearCookie('refreshToken');
      res.json({ message: 'Sesión cerrada exitosamente' });
    } catch (error: any) {
      res.status(500).json({ error: 'Error al cerrar sesión' });
    }
  }

  static async me(req: AuthRequest, res: Response): Promise<void> {
    const userObj = req.user!.toObject();
    delete (userObj as any).password;
    res.json({ user: userObj });
  }

  static async updateProfile(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user!._id.toString();
      const { name, avatar } = req.body;

      const user = await AuthService.updateProfile(userId, { name, avatar });
      res.json({ message: 'Perfil actualizado exitosamente', user });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error al actualizar perfil' });
    }
  }

  static async changePassword(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user!._id.toString();
      const { currentPassword, newPassword } = req.body;
      const refreshToken = req.body.refreshToken || req.cookies?.refreshToken;

      if (!currentPassword || !newPassword) {
        res.status(400).json({ error: 'La contraseña actual y la nueva contraseña son requeridas' });
        return;
      }

      const result = await AuthService.changePasswordFromProfile(userId, currentPassword, newPassword, refreshToken);
      res.json(result);
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error al cambiar contraseña' });
    }
  }
}
