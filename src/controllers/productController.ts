import { Request, Response } from 'express';
import { Product } from '../models/Product';
import { AuthRequest } from '../middlewares/authMiddleware';
import { io } from '../index';

export class ProductController {
  /**
   * Catálogo Público para clientes (/api/products/public)
   */
  static async getPublicProducts(_req: Request, res: Response): Promise<void> {
    try {
      const products = await Product.find({ isActive: { $ne: false } })
        .populate('category', 'name slug')
        .sort({ name: 1 });

      const formatted = products.map((p) => {
        const availableStock = Math.max(0, p.stockTotal - p.reservedStock);
        const isOnSale = Boolean(
          p.saleActive &&
            p.salePrice &&
            p.salePrice > 0 &&
            (!p.saleEndDate || new Date(p.saleEndDate) > new Date())
        );
        const isNew =
          !isOnSale &&
          Date.now() - new Date(p.createdAt).getTime() <= 7 * 24 * 60 * 60 * 1000;

        let computedStatus = '1_en_stock';
        if (availableStock === 0 && p.reservedStock > 0) {
          computedStatus = '2_por_comprar';
        } else if (availableStock === 0 && p.reservedStock === 0) {
          computedStatus = '3_sin_stock';
        }

        return {
          ...p.toObject(),
          availableStock,
          computedStatus,
          isOnSale,
          isNew,
          effectivePrice: isOnSale ? p.salePrice : p.price,
        };
      });

      res.json({ products: formatted });
    } catch (error: any) {
      res.status(500).json({ error: 'Error al obtener catálogo público de productos' });
    }
  }

  /**
   * Listar productos para el panel Admin (/api/products - protegido por products:view)
   */
  static async getProducts(req: Request, res: Response): Promise<void> {
    try {
      const showInactive = req.query.showInactive === 'true';
      const onlyOffers = req.query.onlyOffers === 'true';

      const filter: any = showInactive ? {} : { isActive: { $ne: false } };
      if (onlyOffers) {
        filter.saleActive = true;
      }

      const products = await Product.find(filter)
        .populate('category', 'name slug')
        .sort({ createdAt: -1 });

      const formatted = products.map((p) => {
        const availableStock = Math.max(0, p.stockTotal - p.reservedStock);
        const isOnSale = Boolean(
          p.saleActive &&
            p.salePrice &&
            p.salePrice > 0 &&
            (!p.saleEndDate || new Date(p.saleEndDate) > new Date())
        );
        const isNew =
          !isOnSale &&
          Date.now() - new Date(p.createdAt).getTime() <= 7 * 24 * 60 * 60 * 1000;

        let computedStatus = '1_en_stock';
        if (availableStock === 0 && p.reservedStock > 0) {
          computedStatus = '2_por_comprar';
        } else if (availableStock === 0 && p.reservedStock === 0) {
          computedStatus = '3_sin_stock';
        }

        return {
          ...p.toObject(),
          availableStock,
          computedStatus,
          isOnSale,
          isNew,
          effectivePrice: isOnSale ? p.salePrice : p.price,
        };
      });

      res.json({ products: formatted });
    } catch (error: any) {
      res.status(500).json({ error: 'Error al obtener inventario de productos' });
    }
  }

  /**
   * Crear nuevo producto (/api/products - requiere products:create)
   */
  static async createProduct(req: AuthRequest, res: Response): Promise<void> {
    try {
      const {
        name,
        description,
        price,
        salePrice,
        saleActive,
        saleEndDate,
        stockTotal,
        category,
        imageUrl,
      } = req.body;

      const product = await Product.create({
        name,
        description,
        price,
        salePrice: salePrice !== undefined ? salePrice : undefined,
        saleActive: Boolean(saleActive),
        saleEndDate: saleEndDate ? new Date(saleEndDate) : undefined,
        stockTotal: stockTotal || 0,
        reservedStock: 0,
        category,
        imageUrl,
        isActive: true,
      });

      const populated = await Product.findById(product._id).populate('category', 'name slug');
      io.emit('catalog:updated', { action: 'created', productId: product._id });
      res.status(201).json({ message: 'Producto creado exitosamente', product: populated });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error creando producto' });
    }
  }

  /**
   * Actualizar producto existente (/api/products/:id - requiere products:edit)
   */
  static async updateProduct(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const {
        name,
        description,
        price,
        salePrice,
        saleActive,
        saleEndDate,
        stockTotal,
        category,
        imageUrl,
      } = req.body;

      const product = await Product.findById(id);
      if (!product) {
        res.status(404).json({ error: 'Producto no encontrado' });
        return;
      }

      if (name) product.name = name;
      if (description !== undefined) product.description = description;
      if (price !== undefined) product.price = price;
      if (salePrice !== undefined) product.salePrice = salePrice;
      if (saleActive !== undefined) product.saleActive = Boolean(saleActive);
      if (saleEndDate !== undefined) product.saleEndDate = saleEndDate ? new Date(saleEndDate) : undefined;
      if (stockTotal !== undefined) product.stockTotal = stockTotal;
      if (category) product.category = category;
      if (imageUrl !== undefined) product.imageUrl = imageUrl;

      await product.save();
      const populated = await Product.findById(id).populate('category', 'name slug');

      io.emit('stock:updated', {
        productId: product._id,
        stockTotal: product.stockTotal,
        reservedStock: product.reservedStock,
        availableStock: Math.max(0, product.stockTotal - product.reservedStock),
      });
      io.emit('catalog:updated', { action: 'updated', productId: product._id });

      res.json({ message: 'Producto actualizado exitosamente', product: populated });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error actualizando producto' });
    }
  }

  /**
   * Configurar u Ofertar Producto (/api/products/:id/offer - requiere products:manage_offers)
   */
  static async toggleOffer(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { salePrice, saleActive, saleEndDate } = req.body;

      const product = await Product.findById(id);
      if (!product) {
        res.status(404).json({ error: 'Producto no encontrado' });
        return;
      }

      if (salePrice !== undefined) product.salePrice = salePrice;
      if (saleActive !== undefined) product.saleActive = Boolean(saleActive);
      if (saleEndDate !== undefined) product.saleEndDate = saleEndDate ? new Date(saleEndDate) : undefined;

      await product.save();
      const populated = await Product.findById(id).populate('category', 'name slug');
      io.emit('catalog:updated', { action: 'offer_updated', productId: product._id });

      res.json({ message: 'Oferta de producto actualizada exitosamente', product: populated });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error al actualizar oferta' });
    }
  }

  /**
   * Desactivar producto (Soft Delete) (/api/products/:id - requiere products:delete)
   */
  static async softDeleteProduct(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const product = await Product.findById(id);
      if (!product) {
        res.status(404).json({ error: 'Producto no encontrado' });
        return;
      }

      product.isActive = false;
      await product.save();
      io.emit('catalog:updated', { action: 'deleted', productId: product._id });
      res.json({ message: 'Producto desactivado exitosamente (Soft Delete)' });
    } catch (error: any) {
      res.status(400).json({ error: 'Error desactivando producto' });
    }
  }

  /**
   * Reactivar producto (/api/products/:id/reactivate - requiere products:edit)
   */
  static async reactivateProduct(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const product = await Product.findById(id);
      if (!product) {
        res.status(404).json({ error: 'Producto no encontrado' });
        return;
      }

      product.isActive = true;
      await product.save();
      io.emit('catalog:updated', { action: 'reactivated', productId: product._id });
      res.json({ message: 'Producto reactivado exitosamente' });
    } catch (error: any) {
      res.status(400).json({ error: 'Error reactivando producto' });
    }
  }
}
