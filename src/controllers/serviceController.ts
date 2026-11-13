import { Request, Response } from 'express';
import { Service } from '../models/Service';
import { AuthRequest } from '../middlewares/authMiddleware';

export class ServiceController {
  static async getServices(req: Request, res: Response): Promise<void> {
    try {
      const showInactive = req.query.showInactive === 'true';
      const filter = showInactive ? {} : { isActive: { $ne: false } };

      const services = await Service.find(filter).populate('category', 'name slug').sort({ name: 1 });
      res.json({ services });
    } catch (error: any) {
      res.status(500).json({ error: 'Error al obtener servicios' });
    }
  }

  static async createService(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { name, description, price, durationMinutes, category, imageUrl } = req.body;
      const service = await Service.create({
        name,
        description,
        price,
        durationMinutes,
        category,
        imageUrl,
        isActive: true,
      });

      const populated = await Service.findById(service._id).populate('category', 'name slug');
      res.status(201).json({ message: 'Servicio creado exitosamente', service: populated });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error creando servicio' });
    }
  }

  static async updateService(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { name, description, price, durationMinutes, category, imageUrl } = req.body;

      const service = await Service.findById(id);
      if (!service) {
        res.status(404).json({ error: 'Servicio no encontrado' });
        return;
      }

      if (name) service.name = name;
      if (description !== undefined) service.description = description;
      if (price !== undefined) service.price = price;
      if (durationMinutes !== undefined) service.durationMinutes = durationMinutes;
      if (category) service.category = category;
      if (imageUrl !== undefined) service.imageUrl = imageUrl;

      await service.save();
      const populated = await Service.findById(id).populate('category', 'name slug');
      res.json({ message: 'Servicio actualizado exitosamente', service: populated });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error actualizando servicio' });
    }
  }

  static async softDeleteService(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const service = await Service.findById(id);
      if (!service) {
        res.status(404).json({ error: 'Servicio no encontrado' });
        return;
      }

      service.isActive = false;
      await service.save();
      res.json({ message: 'Servicio desactivado exitosamente (Soft Delete)' });
    } catch (error: any) {
      res.status(400).json({ error: 'Error desactivando servicio' });
    }
  }

  static async reactivateService(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const service = await Service.findById(id);
      if (!service) {
        res.status(404).json({ error: 'Servicio no encontrado' });
        return;
      }

      service.isActive = true;
      await service.save();
      res.json({ message: 'Servicio reactivado exitosamente' });
    } catch (error: any) {
      res.status(400).json({ error: 'Error reactivando servicio' });
    }
  }
}
