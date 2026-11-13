import { Request, Response } from 'express';
import { LandingService } from '../services/landingService';
import { AuthRequest } from '../middlewares/authMiddleware';

export class LandingController {
  /**
   * GET /api/landing
   * Endpoint público para obtener el contenido de la landing page
   */
  static async getLandingContent(_req: Request, res: Response): Promise<void> {
    try {
      const content = await LandingService.getLandingContent();
      res.json(content);
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Error al obtener el contenido de la landing' });
    }
  }

  /**
   * PUT /api/landing
   * Endpoint protegido (authMiddleware + checkPermission('landing', 'edit')) para actualizar la landing
   */
  static async updateLandingContent(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user!._id.toString();
      const updated = await LandingService.updateLandingContent(req.body, userId);
      res.json({
        message: 'Contenido de la landing actualizado exitosamente',
        content: updated,
      });
    } catch (error: any) {
      res.status(400).json({ error: error.message || 'Error al actualizar la landing' });
    }
  }
}
