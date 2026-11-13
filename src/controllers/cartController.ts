import { Response } from 'express';
import { Cart } from '../models/Cart';
import { Product } from '../models/Product';
import { AuthRequest } from '../middlewares/authMiddleware';
import { cartItemExpirationQueue } from '../jobs/cartItemExpirationWorker';
import { io } from '../index';

export class CartController {
  /**
   * Obtener el carrito activo del usuario autenticado
   */
  static async getCart(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user!._id;
      let cart = await Cart.findOne({ user: userId }).populate('items.product');

      if (!cart) {
        cart = await Cart.create({ user: userId, items: [] });
      }

      res.json({ cart });
    } catch (error: any) {
      res.status(500).json({ error: 'Error al obtener el carrito' });
    }
  }

  /**
   * Agregar un item al carrito con reserva atómica de stock en MongoDB ($expr)
   */
  static async addItem(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user!._id;
      const { productId, quantity = 1 } = req.body;

      if (quantity <= 0) {
        res.status(400).json({ error: 'La cantidad debe ser mayor a 0' });
        return;
      }

      // Reserva Atómica en MongoDB contra condiciones de carrera:
      // Solo actualiza si (stockTotal - reservedStock) >= quantity
      const updatedProduct = await Product.findOneAndUpdate(
        {
          _id: productId,
          isActive: true,
          $expr: { $gte: [{ $subtract: ['$stockTotal', '$reservedStock'] }, quantity] },
        },
        { $inc: { reservedStock: quantity } },
        { new: true }
      );

      if (!updatedProduct) {
        res.status(400).json({ error: 'Stock insuficiente o producto no disponible' });
        return;
      }

      // Actualizar Carrito del Usuario en DB
      let cart = await Cart.findOne({ user: userId });
      if (!cart) {
        cart = await Cart.create({ user: userId, items: [] });
      }

      const existingItemIndex = cart.items.findIndex(
        (item) => item.product.toString() === productId
      );

      if (existingItemIndex > -1) {
        cart.items[existingItemIndex].quantity += quantity;
        cart.items[existingItemIndex].reservedAt = new Date();
      } else {
        cart.items.push({
          product: productId,
          quantity,
          reservedAt: new Date(),
        });
      }

      await cart.save();

      // Programar o Re-programar Job Determinista en BullMQ a las 48 horas
      const jobId = `cart-item-${userId}-${productId}`;
      await cartItemExpirationQueue.remove(jobId).catch(() => {});
      await cartItemExpirationQueue.add(
        'expire-item',
        { userId, productId, quantity },
        { jobId, delay: 48 * 60 * 60 * 1000 } // 48 horas
      );

      // Notificar cambio de stock por Socket.io
      const availableStock = Math.max(0, updatedProduct.stockTotal - updatedProduct.reservedStock);
      io.emit('stock:updated', {
        productId,
        stockTotal: updatedProduct.stockTotal,
        reservedStock: updatedProduct.reservedStock,
        availableStock,
      });

      if (availableStock === 0) {
        io.emit('stock:out', { productId, name: updatedProduct.name });
      }

      const populatedCart = await Cart.findById(cart._id).populate('items.product');
      res.json({ message: 'Producto agregado al carrito con reserva de 48h', cart: populatedCart });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error agregando producto al carrito' });
    }
  }

  /**
   * Remover un item del carrito y liberar la reserva de stock
   */
  static async removeItem(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user!._id;
      const { productId } = req.params;

      const cart = await Cart.findOne({ user: userId });
      if (!cart) {
        res.status(404).json({ error: 'Carrito no encontrado' });
        return;
      }

      const item = cart.items.find((i) => i.product.toString() === productId);
      if (!item) {
        res.status(404).json({ error: 'Item no encontrado en el carrito' });
        return;
      }

      const releasedQuantity = item.quantity;
      cart.items = cart.items.filter((i) => i.product.toString() !== productId);
      await cart.save();

      // Decrementar reservedStock atómicamente en Product
      const updatedProduct = await Product.findByIdAndUpdate(
        productId,
        { $inc: { reservedStock: -releasedQuantity } },
        { new: true }
      );

      if (updatedProduct && updatedProduct.reservedStock < 0) {
        updatedProduct.reservedStock = 0;
        await updatedProduct.save();
      }

      // Cancelar Job en BullMQ
      const jobId = `cart-item-${userId}-${productId}`;
      await cartItemExpirationQueue.remove(jobId).catch(() => {});

      if (updatedProduct) {
        const availableStock = Math.max(0, updatedProduct.stockTotal - updatedProduct.reservedStock);
        io.emit('stock:updated', {
          productId,
          stockTotal: updatedProduct.stockTotal,
          reservedStock: updatedProduct.reservedStock,
          availableStock,
        });
      }

      const populatedCart = await Cart.findById(cart._id).populate('items.product');
      res.json({ message: 'Item removido y stock liberado', cart: populatedCart });
    } catch (error: any) {
      res.status(500).json({ error: 'Error removiendo item del carrito' });
    }
  }
}
