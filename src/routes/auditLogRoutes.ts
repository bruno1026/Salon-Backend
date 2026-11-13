import { Router, Response } from 'express';
import { AuditLog } from '../models/AuditLog';
import { authenticateJWT, AuthRequest } from '../middlewares/authMiddleware';

const router: Router = Router();

router.use(authenticateJWT);

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { module, limit } = req.query;
    const filter: any = {};
    if (module) filter.module = module;

    const queryLimit = parseInt(limit as string) || 50;

    const logs = await AuditLog.find(filter)
      .populate('userId', 'name email role')
      .sort({ createdAt: -1 })
      .limit(queryLimit);

    res.json({ logs });
  } catch (error: any) {
    res.status(500).json({ error: 'Error al obtener logs de auditoría' });
  }
});

export default router;
