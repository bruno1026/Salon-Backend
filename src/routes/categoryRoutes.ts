import { Router } from 'express';
import { CategoryController } from '../controllers/categoryController';
import { authenticateJWT, checkPermission } from '../middlewares/authMiddleware';

const router: Router = Router();

// Public route for catalog retrieval
router.get('/', CategoryController.getCategories);

// Protected Admin CRUD routes
router.use(authenticateJWT);
router.post('/', checkPermission('admin', 'services'), CategoryController.createCategory);
router.put('/:id', checkPermission('admin', 'services'), CategoryController.updateCategory);
router.delete('/:id', checkPermission('admin', 'services'), CategoryController.softDeleteCategory);
router.put('/:id/reactivate', checkPermission('admin', 'services'), CategoryController.reactivateCategory);

export default router;
