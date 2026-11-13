import { Schema, model, Document } from 'mongoose';

export interface IBusiness extends Document {
  name: string;
  slug: string;
  whatsappNumber: string;
  email?: string;
  branding: {
    primaryColor: string;
    logo?: string;
  };
  modules: {
    appointmentsEnabled: boolean;
    ecommerceEnabled: boolean;
    landingEnabled: boolean;
  };
  config: {
    depositAmount: number;
    businessHours: {
      start: string;
      end: string;
      slotMinutes: number;
    };
  };
  createdAt: Date;
  updatedAt: Date;
}

const BusinessSchema = new Schema<IBusiness>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    whatsappNumber: {
      type: String,
      required: true,
      validate: {
        validator: (v: string) => /^\+\d{10,15}$/.test(v),
        message: (props: { value: string }) => `${props.value} no es un número E.164 válido (+521XXXXXXXXXX)!`,
      },
    },
    email: { type: String, trim: true, lowercase: true },
    branding: {
      primaryColor: { type: String, default: '#3B82F6' },
      logo: { type: String },
    },
    modules: {
      appointmentsEnabled: { type: Boolean, default: true },
      ecommerceEnabled: { type: Boolean, default: false },
      landingEnabled: { type: Boolean, default: true },
    },
    config: {
      depositAmount: { type: Number, default: 100, min: 0 },
      businessHours: {
        start: { type: String, default: '09:00' },
        end: { type: String, default: '19:00' },
        slotMinutes: { type: Number, default: 30 },
      },
    },
  },
  { timestamps: true }
);

export const Business = model<IBusiness>('Business', BusinessSchema);
