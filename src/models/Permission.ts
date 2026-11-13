import { Schema, model, Document } from 'mongoose';

export interface IPermission extends Document {
  module: 'appointments' | 'ecommerce' | 'landing' | 'reports' | 'admin' | 'services' | 'products' | 'orders';
  action: string;
  description?: string;
}

const PermissionSchema = new Schema<IPermission>(
  {
    module: {
      type: String,
      required: true,
      enum: ['appointments', 'ecommerce', 'landing', 'reports', 'admin', 'services', 'products', 'orders'],
    },
    action: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
  },
  { timestamps: true }
);

PermissionSchema.index({ module: 1, action: 1 }, { unique: true });

export const Permission = model<IPermission>('Permission', PermissionSchema);
