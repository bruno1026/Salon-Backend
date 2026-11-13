import { Response } from 'express';
import { User } from '../models/User';
import { Permission } from '../models/Permission';
import { redis } from '../config/redis';
import { AuthRequest } from '../middlewares/authMiddleware';
import { AuditService } from '../services/auditService';
import bcrypt from 'bcryptjs';

export class UserController {
  /**
   * Obtiene la lista de usuarios y personal con sus permisos
   */
  static async getUsers(req: AuthRequest, res: Response): Promise<void> {
    try {
      const showInactive = req.query.showInactive === 'true';
      const filter = showInactive ? {} : { isActive: { $ne: false } };

      const users = await User.find(filter)
        .select('-password')
        .populate('permissions', 'module action description')
        .sort({ createdAt: -1 });

      const activeSessionKeys = await redis.keys('refresh_token:*');
      const activeUserIds = new Set(activeSessionKeys.map((key) => key.replace('refresh_token:', '')));

      const usersWithSession = users.map((u) => ({
        ...u.toObject(),
        hasActiveSession: activeUserIds.has(u._id.toString()),
      }));

      res.json({ users: usersWithSession });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error al obtener usuarios' });
    }
  }

  /**
   * Alta de nuevo Personal / Admin (Con verified: true automático)
   */
  static async createUser(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { name, email, phone, password, role, permissionIds } = req.body;

      if (role === 'user') {
        res.status(400).json({ error: 'Este formulario es exclusivo para Personal (admin/superadmin). Los clientes deben registrarse vía público.' });
        return;
      }

      const existingUser = await User.findOne({ $or: [{ email }, { phone }] });
      if (existingUser) {
        res.status(400).json({ error: 'El correo electrónico o teléfono ya se encuentra registrado.' });
        return;
      }

      const hashedPassword = await bcrypt.hash(password, 10);

      const newUser = await User.create({
        name,
        email,
        phone,
        password: hashedPassword,
        role: role || 'admin',
        verified: true, // Automáticamente verificado al ser creado por SuperAdmin
        isActive: true,
        permissions: permissionIds || [],
      });

      await AuditService.record({
        userId: req.user!._id.toString(),
        action: 'user_created',
        module: 'admin',
        severity: 'info',
        metadata: { createdUserId: newUser._id, createdRole: role },
      });

      const populated = await User.findById(newUser._id).select('-password').populate('permissions');
      res.status(201).json({ message: 'Personal creado exitosamente con cuenta verificada', user: populated });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error al crear usuario' });
    }
  }

  /**
   * Edición de datos de usuario (Lápiz / Edit)
   */
  static async updateUser(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, email, phone, role, password } = req.body;

      const user = await User.findById(id);
      if (!user) {
        res.status(404).json({ error: 'Usuario no encontrado' });
        return;
      }

      if (name) user.name = name;
      if (email) user.email = email;
      if (phone) user.phone = phone;
      if (role) user.role = role;
      if (password && password.trim().length > 0) {
        user.password = await bcrypt.hash(password.trim(), 10);
      }

      await user.save();

      await AuditService.record({
        userId: req.user!._id.toString(),
        action: 'user_edited',
        module: 'admin',
        severity: 'info',
        metadata: { targetUserId: id, name, email, role, passwordChanged: !!password },
      });

      const updated = await User.findById(id).select('-password').populate('permissions');
      res.json({ message: 'Usuario actualizado exitosamente', user: updated });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error actualizando usuario' });
    }
  }

  /**
   * Soft Delete de usuario (Papelera -> isActive: false)
   */
  static async softDeleteUser(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const user = await User.findById(id);
      if (!user) {
        res.status(404).json({ error: 'Usuario no encontrado' });
        return;
      }

      user.isActive = false;
      await user.save();

      // Revocar sesión en Redis inmediatamente al dar de baja
      await redis.del(`refresh_token:${id}`);

      await AuditService.record({
        userId: req.user!._id.toString(),
        action: 'user_deleted',
        module: 'admin',
        severity: 'warning',
        metadata: { targetUserId: id, softDeleted: true },
      });

      res.json({ message: 'Usuario desactivado exitosamente (Soft Delete)' });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error desactivando usuario' });
    }
  }

  /**
   * Reactivar usuario (isActive: true)
   */
  static async reactivateUser(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const user = await User.findById(id);
      if (!user) {
        res.status(404).json({ error: 'Usuario no encontrado' });
        return;
      }

      user.isActive = true;
      await user.save();

      await AuditService.record({
        userId: req.user!._id.toString(),
        action: 'user_edited',
        module: 'admin',
        severity: 'info',
        metadata: { targetUserId: id, reactivated: true },
      });

      res.json({ message: 'Usuario reactivado exitosamente' });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error reactivando usuario' });
    }
  }

  /**
   * Actualizar Permisos Granulares directamente (Escudo / Shield)
   */
  static async updateUserPermissions(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { permissionIds } = req.body;

      const user = await User.findById(id);
      if (!user) {
        res.status(404).json({ error: 'Usuario no encontrado' });
        return;
      }

      user.permissions = permissionIds || [];
      await user.save();

      await AuditService.record({
        userId: req.user!._id.toString(),
        action: 'permission_changed',
        module: 'admin',
        severity: 'warning',
        metadata: { targetUserId: id, permissionCount: user.permissions.length },
      });

      const updated = await User.findById(id).select('-password').populate('permissions');
      res.json({ message: 'Permisos granulares actualizados exitosamente', user: updated });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error actualizando permisos' });
    }
  }

  /**
   * Consulta la sesión activa de un usuario en Redis
   */
  static async getUserSession(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const sessionKey = `refresh_token:${id}`;
      const token = await redis.get(sessionKey);

      if (!token) {
        res.json({ active: false, session: null });
        return;
      }

      const ttl = await redis.ttl(sessionKey);
      res.json({
        active: true,
        session: {
          userId: id,
          expiresInSeconds: ttl,
          loginAt: new Date(Date.now() - (7 * 24 * 60 * 60 - ttl) * 1000).toISOString(),
          ip: req.ip || '127.0.0.1',
          userAgent: req.headers['user-agent'] || 'Desconocido',
        },
      });
    } catch (error: any) {
      res.status(500).json({ error: 'Error al consultar sesión de Redis' });
    }
  }

  /**
   * Revoca y fuerza el cierre de sesión de un usuario en Redis
   */
  static async revokeUserSession(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const sessionKey = `refresh_token:${id}`;
      await redis.del(sessionKey);

      await AuditService.record({
        userId: req.user!._id.toString(),
        action: 'session_revoked',
        module: 'admin',
        severity: 'warning',
        metadata: { targetUserId: id },
      });

      res.json({ message: 'Sesión revocada exitosamente en Redis.' });
    } catch (error: any) {
      res.status(500).json({ error: 'Error al revocar sesión en Redis' });
    }
  }

  /**
   * Obtiene la lista de todos los permisos de la aplicación
   */
  static async getPermissions(_req: AuthRequest, res: Response): Promise<void> {
    try {
      const permissions = await Permission.find().sort({ module: 1, action: 1 });
      res.json({ permissions });
    } catch (error: any) {
      res.status(500).json({ error: 'Error al obtener lista de permisos' });
    }
  }
}
