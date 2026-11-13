import { Schema, model, Document, Types } from 'mongoose';

export type AuditAction =
  | 'login'
  | 'logout'
  | 'user_created'
  | 'user_edited'
  | 'user_deleted'
  | 'appointment_created'
  | 'appointment_confirmed'
  | 'appointment_assigned'
  | 'appointment_cancelled'
  | 'cart_purchase'
  | 'stock_out'
  | 'permission_changed'
  | 'session_force_closed'
  | 'session_revoked'
  | 'password_change';

export interface IAuditLog extends Document {
  userId?: Types.ObjectId;
  action: AuditAction;
  module: 'auth' | 'appointments' | 'ecommerce' | 'landing' | 'admin';
  severity: 'success' | 'info' | 'warning' | 'error';
  metadata: Record<string, unknown>;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true },
    module: {
      type: String,
      required: true,
      enum: ['auth', 'appointments', 'ecommerce', 'landing', 'admin'],
    },
    severity: {
      type: String,
      required: true,
      enum: ['success', 'info', 'warning', 'error'],
    },
    metadata: { type: Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

AuditLogSchema.index({ userId: 1 });
AuditLogSchema.index({ module: 1 });
AuditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 15552000 }); // 180 days TTL

export const AuditLog = model<IAuditLog>('AuditLog', AuditLogSchema);
