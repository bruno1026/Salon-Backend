import { AuditLog, AuditAction } from '../models/AuditLog';
import { logger } from '../config/logger';
import { Types } from 'mongoose';

export interface RecordAuditParams {
  userId?: Types.ObjectId | string;
  action: AuditAction;
  module: 'auth' | 'appointments' | 'ecommerce' | 'landing' | 'admin';
  severity: 'success' | 'info' | 'warning' | 'error';
  metadata?: Record<string, unknown>;
}

export class AuditService {
  /**
   * Graba una entrada de auditoría de negocio en la colección AuditLog
   */
  static async record({ userId, action, module, severity, metadata = {} }: RecordAuditParams): Promise<void> {
    try {
      await AuditLog.create({
        userId: userId ? new Types.ObjectId(userId) : undefined,
        action,
        module,
        severity,
        metadata,
      });

      logger.info(`[AuditLog recorded] action=${action} module=${module} severity=${severity}`);
    } catch (error) {
      logger.error(`Error grabando AuditLog: ${(error as Error).message}`);
    }
  }
}
