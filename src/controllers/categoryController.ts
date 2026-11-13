import { Request, Response } from 'express';
import { Category } from '../models/Category';
import { AuthRequest } from '../middlewares/authMiddleware';

export class CategoryController {
  static async getCategories(req: Request, res: Response): Promise<void> {
    try {
      const showInactive = req.query.showInactive === 'true';
      const type = req.query.type as string; // 'service' | 'product'

      const filter: any = {};
      if (!showInactive) filter.isActive = { $ne: false };
      if (type && ['service', 'product'].includes(type)) filter.type = type;

      const categories = await Category.find(filter).sort({ name: 1 });
      res.json({ categories });
    } catch (error: any) {
      res.status(500).json({ error: 'Error al obtener categorías' });
    }
  }

  static async createCategory(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { name, description, type = 'service' } = req.body;
      const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${Date.now()}`;

      const category = await Category.create({ name, slug, description, type, isActive: true });
      res.status(201).json({ message: 'Categoría creada exitosamente', category });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error creando categoría' });
    }
  }

  static async updateCategory(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, description, type } = req.body;

      const category = await Category.findById(id);
      if (!category) {
        res.status(404).json({ error: 'Categoría no encontrada' });
        return;
      }

      if (name) {
        category.name = name;
        category.slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${Date.now()}`;
      }
      if (description !== undefined) category.description = description;
      if (type && ['service', 'product'].includes(type)) category.type = type;

      await category.save();
      res.json({ message: 'Categoría actualizada exitosamente', category });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error actualizando categoría' });
    }
  }

  static async softDeleteCategory(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const category = await Category.findById(id);
      if (!category) {
        res.status(404).json({ error: 'Categoría no encontrada' });
        return;
      }

      category.isActive = false;
      await category.save();
      res.json({ message: 'Categoría desactivada exitosamente' });
    } catch (error: any) {
      res.status(400).json({ error: 'Error desactivando categoría' });
    }
  }

  static async reactivateCategory(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const category = await Category.findById(id);
      if (!category) {
        res.status(404).json({ error: 'Categoría no encontrada' });
        return;
      }

      category.isActive = true;
      await category.save();
      res.json({ message: 'Categoría reactivada exitosamente' });
    } catch (error: any) {
      res.status(400).json({ error: 'Error reactivando categoría' });
    }
  }
}
