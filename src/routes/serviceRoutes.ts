import { Router } from 'express';
import { ServiceController } from '../controllers/serviceController';
import { authenticateJWT, checkPermission } from '../middlewares/authMiddleware';

const router: Router = Router();

// Public route for catalog retrieval
router.get('/', ServiceController.getServices);

// Protected Admin CRUD routes
router.use(authenticateJWT);
router.post('/', checkPermission('admin', 'services'), ServiceController.createService);
router.put('/:id', checkPermission('admin', 'services'), ServiceController.updateService);
router.delete('/:id', checkPermission('admin', 'services'), ServiceController.softDeleteService);
router.put('/:id/reactivate', checkPermission('admin', 'services'), ServiceController.reactivateService);

export default router;
