import { Schema, model, Document, Types } from 'mongoose';

export interface IUser extends Document {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: 'superadmin' | 'admin' | 'user';
  permissions: Types.ObjectId[];
  twoFactorEnabled: boolean;
  twoFactorMethod: 'whatsapp' | 'email';
  verified: boolean;
  isActive: boolean;
  avatar?: string;
  refreshTokens: string[];
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, unique: true, sparse: true, trim: true },
    password: { type: String, required: true },
    avatar: { type: String },
    role: {
      type: String,
      required: true,
      enum: ['superadmin', 'admin', 'user'],
      default: 'user',
    },
    permissions: [{ type: Schema.Types.ObjectId, ref: 'Permission' }],
    twoFactorEnabled: { type: Boolean, default: true },
    twoFactorMethod: { type: String, enum: ['whatsapp', 'email'], default: 'whatsapp' },
    verified: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    refreshTokens: [{ type: String }],
  },
  { timestamps: true }
);

export const User = model<IUser>('User', UserSchema);
