import { Schema, model, Document, Types } from 'mongoose';

export interface IAppointment extends Document {
  user: Types.ObjectId;
  guestOf?: Types.ObjectId;
  guestName?: string;
  guestPhone?: string;
  services: Types.ObjectId[];
  suggestedServiceText?: string;
  date: Date;
  time: string | null;
  totalDuration: number;
  status: 'pending' | 'confirmed' | 'reminded' | 'cancelled_noshow' | 'cancelled_admin' | 'completed';
  depositAmount: number;
  depositMethod?: 'paypal' | 'manual_transfer';
  depositConfirmed: boolean;
  depositProofUrl?: string;
  depositExpiresAt: Date;
  confirmedBy?: Types.ObjectId;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const AppointmentSchema = new Schema<IAppointment>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    guestOf: { type: Schema.Types.ObjectId, ref: 'User' },
    guestName: { type: String, trim: true },
    guestPhone: {
      type: String,
      trim: true,
      validate: {
        validator: (v: string) => !v || /^\+\d{10,15}$/.test(v),
        message: (props: { value: string }) => `${props.value} no es un número E.164 válido (+521XXXXXXXXXX)!`,
      },
    },
    services: [{ type: Schema.Types.ObjectId, ref: 'Service' }],
    suggestedServiceText: { type: String, trim: true },
    date: { type: Date, required: true },
    time: { type: String, default: null },
    totalDuration: { type: Number, default: 30, min: 5 },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'confirmed', 'reminded', 'cancelled_noshow', 'cancelled_admin', 'completed'],
      default: 'pending',
    },
    depositAmount: { type: Number, required: true, default: 100 },
    depositMethod: { type: String, enum: ['paypal', 'manual_transfer'] },
    depositConfirmed: { type: Boolean, default: false },
    depositProofUrl: { type: String, trim: true },
    depositExpiresAt: { type: Date, required: true },
    confirmedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

AppointmentSchema.index({ user: 1, date: 1 });
AppointmentSchema.index({ date: 1, time: 1 });
AppointmentSchema.index({ status: 1 });

export const Appointment = model<IAppointment>('Appointment', AppointmentSchema);
