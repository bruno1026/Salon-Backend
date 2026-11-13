import { Schema, model, Document, Types } from 'mongoose';

export interface IOrderItem {
  product: Types.ObjectId;
  productName: string;
  quantity: number;
  unitPrice: number;
}

export interface IOrder extends Document {
  user?: Types.ObjectId;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  notes?: string;
  items: IOrderItem[];
  totalAmount: number;
  paymentMethod: 'paypal' | 'terminal_store' | 'cash_store';
  paymentStatus: 'completed' | 'payment_pending_store' | 'cancelled';
  ticketNumber: string;
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IOrderItem>(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const OrderSchema = new Schema<IOrder>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    customerName: { type: String, trim: true },
    customerPhone: { type: String, trim: true },
    customerEmail: { type: String, trim: true },
    notes: { type: String, trim: true },
    items: [OrderItemSchema],
    totalAmount: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      required: true,
      enum: ['paypal', 'terminal_store', 'cash_store'],
    },
    paymentStatus: {
      type: String,
      required: true,
      enum: ['completed', 'payment_pending_store', 'cancelled'],
      default: 'payment_pending_store',
    },
    ticketNumber: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

OrderSchema.index({ user: 1 });
OrderSchema.index({ ticketNumber: 1 });
OrderSchema.index({ createdAt: -1 });

export const Order = model<IOrder>('Order', OrderSchema);
