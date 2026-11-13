import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { User, IUser } from '../models/User';
import { Permission } from '../models/Permission';
import { Types } from 'mongoose';

export interface AuthRequest extends Request {
  user?: IUser & { _id: Types.ObjectId };
}

export const authenticateJWT = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Acceso no autorizado: Token de acceso no provisto' });
    return;
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, config.jwtSecret) as { userId: string; role: string };
    const user = await User.findById(decoded.userId).populate('permissions');

    if (!user) {
      res.status(401).json({ error: 'Acceso no autorizado: Usuario inexistente o inactivo' });
      return;
    }

    req.user = user as IUser & { _id: Types.ObjectId };
    next();
  } catch (error) {
    res.status(401).json({ error: 'Acceso no autorizado: Token expirado o inválido' });
  }
};

export const optionalAuthenticateJWT = async (req: AuthRequest, _res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, config.jwtSecret) as { userId: string; role: string };
    const user = await User.findById(decoded.userId).populate('permissions');

    if (user && user.isActive !== false) {
      req.user = user as IUser & { _id: Types.ObjectId };
    }
  } catch (error) {
    // Continúa como invitado si el token no es válido o está expirado
  }

  next();
};

export const requireRole = (...roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Acceso no autorizado' });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: `Acceso prohibido: Se requiere rol [${roles.join(' | ')}]` });
      return;
    }

    next();
  };
};

export const checkPermission = (moduleName: string, actionName: string) => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({ error: 'Acceso no autorizado' });
      return;
    }

    // Superadmin posee todos los permisos automáticamente
    if (req.user.role === 'superadmin') {
      next();
      return;
    }

    try {
      // Buscar el ID del permiso
      const perm = await Permission.findOne({ module: moduleName, action: actionName });
      if (!perm) {
        res.status(403).json({ error: `Permiso de sistema no definido: [${moduleName}:${actionName}]` });
        return;
      }

      // Verificar si el usuario lo tiene asignado
      const hasPerm = req.user.permissions.some(
        (userPerm: any) => userPerm._id?.toString() === perm._id.toString() || userPerm.toString() === perm._id.toString()
      );

      if (!hasPerm) {
        res.status(403).json({ error: `Permiso insuficiente: Se requiere [${moduleName}:${actionName}]` });
        return;
      }

      next();
    } catch (error) {
      res.status(500).json({ error: 'Error interno verificando permisos' });
    }
  };
};
