import { Router } from 'express';
import { ProductController } from '../controllers/productController';
import { authenticateJWT, checkPermission } from '../middlewares/authMiddleware';

const router: Router = Router();

// Public route for shop catalog
router.get('/public', ProductController.getPublicProducts);

// Protected Admin CRUD routes
router.use(authenticateJWT);
router.get('/', checkPermission('products', 'view'), ProductController.getProducts);
router.post('/', checkPermission('products', 'create'), ProductController.createProduct);
router.put('/:id', checkPermission('products', 'edit'), ProductController.updateProduct);
router.put('/:id/offer', checkPermission('products', 'manage_offers'), ProductController.toggleOffer);
router.delete('/:id', checkPermission('products', 'delete'), ProductController.softDeleteProduct);
router.put('/:id/reactivate', checkPermission('products', 'edit'), ProductController.reactivateProduct);

export default router;
