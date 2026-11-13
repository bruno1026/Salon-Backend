import { Queue, Worker, Job } from 'bullmq';
import { redis } from '../config/redis';
import { Product } from '../models/Product';
import { Cart } from '../models/Cart';
import { io } from '../index';
import { logger } from '../config/logger';

const CART_EXPIRATION_QUEUE = 'cart-item-expiration-queue';

export const cartItemExpirationQueue = new Queue(CART_EXPIRATION_QUEUE, {
  connection: redis,
});

export const cartItemExpirationWorker = new Worker(
  CART_EXPIRATION_QUEUE,
  async (job: Job) => {
    const { userId, productId, quantity } = job.data;
    logger.info(`BullMQ 48h Worker: Expirando item reservado del carrito [User: ${userId}, Product: ${productId}, Qty: ${quantity}]`);

    // 1. Remover item del carrito
    const cart = await Cart.findOne({ user: userId });
    if (cart) {
      cart.items = cart.items.filter((item) => item.product.toString() !== productId);
      await cart.save();
    }

    // 2. Decrementar reservedStock atómicamente en MongoDB
    const updatedProduct = await Product.findByIdAndUpdate(
      productId,
      { $inc: { reservedStock: -quantity } },
      { new: true }
    );

    if (updatedProduct) {
      if (updatedProduct.reservedStock < 0) {
        updatedProduct.reservedStock = 0;
        await updatedProduct.save();
      }

      // 3. Notificar en tiempo real por Socket.io
      const availableStock = updatedProduct.stockTotal - updatedProduct.reservedStock;
      io.emit('stock:updated', {
        productId,
        stockTotal: updatedProduct.stockTotal,
        reservedStock: updatedProduct.reservedStock,
        availableStock,
      });

      if (availableStock === 0) {
        io.emit('stock:out', { productId, name: updatedProduct.name });
      }
    }
  },
  { connection: redis }
);

cartItemExpirationWorker.on('completed', (job) => {
  logger.info(`BullMQ Worker: Job de expiración de carrito completado [JobId: ${job.id}]`);
});

cartItemExpirationWorker.on('failed', (job, err) => {
  logger.error(`BullMQ Worker: Job de expiración de carrito falló [JobId: ${job?.id}]: ${err.message}`);
});
