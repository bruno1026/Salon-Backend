import { Response } from 'express';
import { Order, IOrder } from '../models/Order';
import { Cart } from '../models/Cart';
import { Product } from '../models/Product';
import { AuthRequest } from '../middlewares/authMiddleware';
import { cartItemExpirationQueue } from '../jobs/cartItemExpirationWorker';
import { AuditService } from '../services/auditService';
import { io } from '../index';

export class OrderController {
  /**
   * Listar todas las órdenes para el panel Admin (Datatable 3)
   */
  static async getOrders(_req: AuthRequest, res: Response): Promise<void> {
    try {
      const orders = await Order.find()
        .populate('user', 'name email phone')
        .populate('items.product')
        .sort({ createdAt: -1 });

      res.json({ orders });
    } catch (error: any) {
      res.status(500).json({ error: 'Error al obtener órdenes' });
    }
  }

  /**
   * Procesar el checkout del carrito (PayPal / Terminal / Efectivo)
   * Soporta tanto clientes autenticados como compras de invitados sin registro.
   */
  static async checkout(req: AuthRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      const userId = user?._id;
      const {
        paymentMethod,
        items: directItems,
        customerName,
        customerPhone,
        customerEmail,
        notes,
      } = req.body;

      if (!['paypal', 'terminal_store', 'cash_store'].includes(paymentMethod)) {
        res.status(400).json({ error: 'Método de pago no válido' });
        return;
      }

      let orderItems: any[] = [];
      let totalAmount = 0;

      // 1. Si se envían items directos (carrito de invitado o del cliente frontend)
      if (directItems && Array.isArray(directItems) && directItems.length > 0) {
        for (const item of directItems) {
          const product = await Product.findById(item.productId || item.product);
          if (!product || !product.isActive) {
            res.status(400).json({ error: 'Uno de los productos seleccionados ya no está disponible.' });
            return;
          }

          const quantity = Math.max(1, parseInt(item.quantity, 10) || 1);
          const availableStock = Math.max(0, product.stockTotal - product.reservedStock);

          if (availableStock < quantity) {
            res.status(400).json({
              error: `Stock insuficiente para "${product.name}". Disponibles: ${availableStock}, solicitados: ${quantity}`,
            });
            return;
          }

          const isOnSale = Boolean(
            product.saleActive &&
              product.salePrice &&
              product.salePrice > 0 &&
              (!product.saleEndDate || new Date(product.saleEndDate) > new Date())
          );
          const unitPrice = isOnSale ? product.salePrice! : product.price;
          totalAmount += unitPrice * quantity;

          orderItems.push({
            product: product._id,
            productName: product.name,
            quantity,
            unitPrice,
          });

          // Si el usuario estaba logueado y tenía job de BullMQ, cancelarlo
          if (userId) {
            const jobId = `cart-item-${userId}-${product._id}`;
            await cartItemExpirationQueue.remove(jobId).catch(() => {});
          }
        }

        // Si el usuario estaba logueado, vaciamos también su carrito en MongoDB
        if (userId) {
          await Cart.findOneAndUpdate({ user: userId }, { $set: { items: [] } });
        }
      } else if (userId) {
        // 2. Si no envió items directos pero está logueado, leer desde Cart en MongoDB
        const cart = await Cart.findOne({ user: userId }).populate('items.product');
        if (!cart || cart.items.length === 0) {
          res.status(400).json({ error: 'El carrito está vacío' });
          return;
        }

        for (const cartItem of cart.items) {
          const product = cartItem.product as any;
          if (!product) continue;

          const isOnSale = Boolean(
            product.saleActive &&
              product.salePrice &&
              product.salePrice > 0 &&
              (!product.saleEndDate || new Date(product.saleEndDate) > new Date())
          );
          const unitPrice = isOnSale ? product.salePrice : product.price;
          totalAmount += unitPrice * cartItem.quantity;

          orderItems.push({
            product: product._id,
            productName: product.name,
            quantity: cartItem.quantity,
            unitPrice,
          });

          const jobId = `cart-item-${userId}-${product._id}`;
          await cartItemExpirationQueue.remove(jobId).catch(() => {});
        }

        cart.items = [];
        await cart.save();
      } else {
        res.status(400).json({ error: 'El carrito está vacío o no contiene productos válidos.' });
        return;
      }

      if (orderItems.length === 0) {
        res.status(400).json({ error: 'El carrito está vacío' });
        return;
      }

      const isCompletedOnline = paymentMethod === 'paypal';
      const ticketNumber = `TKT-${Date.now().toString().slice(-8)}`;

      const order = await Order.create({
        user: userId || undefined,
        customerName: customerName || user?.name || 'Cliente Invitado',
        customerPhone: customerPhone || user?.phone || '',
        customerEmail: customerEmail || user?.email || '',
        notes: notes || '',
        items: orderItems,
        totalAmount,
        paymentMethod,
        paymentStatus: isCompletedOnline ? 'completed' : 'payment_pending_store',
        ticketNumber,
      });

      // Actualizar inventario de productos en tiempo real
      for (const item of orderItems) {
        if (isCompletedOnline) {
          // Pago en línea: se descuenta del stock total
          const updatedProd = await Product.findByIdAndUpdate(
            item.product,
            {
              $inc: {
                stockTotal: -item.quantity,
              },
            },
            { new: true }
          );

          if (updatedProd) {
            const availableStock = Math.max(0, updatedProd.stockTotal - updatedProd.reservedStock);
            io.emit('stock:updated', {
              productId: updatedProd._id,
              stockTotal: updatedProd.stockTotal,
              reservedStock: updatedProd.reservedStock,
              availableStock,
            });

            if (availableStock === 0) {
              io.emit('stock:out', { productId: updatedProd._id, name: updatedProd.name });
            }
          }
        } else {
          // Pago en tienda: se reserva el stock para asegurar la entrega en sucursal
          const updatedProd = await Product.findByIdAndUpdate(
            item.product,
            {
              $inc: {
                reservedStock: item.quantity,
              },
            },
            { new: true }
          );

          if (updatedProd) {
            const availableStock = Math.max(0, updatedProd.stockTotal - updatedProd.reservedStock);
            io.emit('stock:updated', {
              productId: updatedProd._id,
              stockTotal: updatedProd.stockTotal,
              reservedStock: updatedProd.reservedStock,
              availableStock,
            });

            if (availableStock === 0) {
              io.emit('stock:out', { productId: updatedProd._id, name: updatedProd.name });
            }
          }
        }
      }

      // Registro de Auditoría
      await AuditService.record({
        userId: userId ? userId.toString() : undefined,
        action: 'cart_purchase',
        module: 'ecommerce',
        severity: 'info',
        metadata: {
          orderId: order._id,
          ticketNumber,
          totalAmount,
          paymentMethod,
          isGuest: !userId,
          customerName: order.customerName,
        },
      });

      const populatedOrder = await Order.findById(order._id).populate('user', 'name email phone');
      const tickets = OrderController.generateDualTickets(populatedOrder!);

      res.status(201).json({
        message: isCompletedOnline ? '¡Compra completada con éxito!' : 'Reserva completada exitosamente. Pendiente de pago en tienda.',
        order: populatedOrder,
        tickets,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error al procesar el checkout' });
    }
  }

  /**
   * Confirmación manual de pago en tienda (Efectivo / Terminal) por Staff
   */
  static async confirmPaymentInStore(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const order = await Order.findById(id).populate('user', 'name email phone');

      if (!order) {
        res.status(404).json({ error: 'Órden no encontrada' });
        return;
      }

      if (order.paymentStatus === 'completed') {
        res.status(400).json({ error: 'La orden ya se encuentra cobrada' });
        return;
      }

      order.paymentStatus = 'completed';
      await order.save();

      // Mover stock de "reservado" a "vendido" y remover job de expiración
      for (const item of order.items) {
        const jobId = `cart-item-${order.user}-${item.product}`;
        await cartItemExpirationQueue.remove(jobId).catch(() => {});

        const updatedProd = await Product.findByIdAndUpdate(
          item.product,
          {
            $inc: {
              stockTotal: -item.quantity,
              reservedStock: -item.quantity,
            },
          },
          { new: true }
        );

        if (updatedProd) {
          const availableStock = Math.max(0, updatedProd.stockTotal - updatedProd.reservedStock);
          io.emit('stock:updated', {
            productId: updatedProd._id,
            stockTotal: updatedProd.stockTotal,
            reservedStock: updatedProd.reservedStock,
            availableStock,
          });

          if (availableStock === 0) {
            io.emit('stock:out', { productId: updatedProd._id, name: updatedProd.name });
          }
        }
      }

      // Registro de Auditoría
      await AuditService.record({
        userId: req.user!._id.toString(),
        action: 'cart_purchase',
        module: 'ecommerce',
        severity: 'info',
        metadata: { orderId: order._id, ticketNumber: order.ticketNumber, inStoreConfirmed: true },
      });

      const tickets = OrderController.generateDualTickets(order);
      res.json({ message: 'Pago en tienda verificado exitosamente', order, tickets });
    } catch (error: any) {
      res.status(500).json({ error: 'Error al confirmar pago en tienda' });
    }
  }

  /**
   * Genera la estructura de Tickets Duales (Ticket Cliente + Ticket Staff Orden de Preparación)
   */

  private static generateDualTickets(order: IOrder & { user?: any }) {
    const customerName = order.customerName || order.user?.name || 'Cliente';
    const customerPhone = order.customerPhone || order.user?.phone || 'No registrado';
    const dateStr = new Date(order.createdAt).toLocaleString();

    const clientTicket = {
      title: 'Comprobante de Venta - AppSalon 2.0',
      ticketNumber: order.ticketNumber,
      date: dateStr,
      customer: customerName,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      items: order.items.map((i) => ({
        name: i.productName,
        quantity: i.quantity,
        unitPrice: `$${i.unitPrice} MXN`,
        subtotal: `$${i.unitPrice * i.quantity} MXN`,
      })),
      totalAmount: `$${order.totalAmount} MXN`,
      note: '¡Gracias por tu compra en AppSalon 2.0! Muestra este ticket al recoger.',
    };

    const staffTicket = {
      title: 'ORDEN DE PREPARACIÓN (STAFF)',
      ticketNumber: order.ticketNumber,
      date: dateStr,
      customer: `${customerName} (${customerPhone})`,
      paymentStatus: order.paymentStatus === 'completed' ? 'PAGADO EN CAJA / LÍNEA' : 'PENDIENTE COBRO EN SUCURSAL',
      items: order.items.map((i) => ({
        name: i.productName,
        quantity: i.quantity,
      })),
      action: 'Preparar empaque de productos para entrega en mostrador.',
    };

    return { clientTicket, staffTicket };
  }
}
