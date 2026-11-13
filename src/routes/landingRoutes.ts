import { Router } from 'express';
import { LandingController } from '../controllers/landingController';
import { authenticateJWT, checkPermission } from '../middlewares/authMiddleware';

const router: Router = Router();

// Endpoint público para obtener el contenido de la landing
router.get('/', LandingController.getLandingContent);

// Endpoint protegido para actualizar el contenido (SuperAdmin o Admin con permiso landing:edit)
router.put('/', authenticateJWT, checkPermission('landing', 'edit'), LandingController.updateLandingContent);

export default router;
