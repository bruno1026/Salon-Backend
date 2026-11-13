import { Router } from 'express';
import { CartController } from '../controllers/cartController';
import { authenticateJWT } from '../middlewares/authMiddleware';

const router: Router = Router();

router.use(authenticateJWT);

router.get('/', CartController.getCart);
router.post('/items', CartController.addItem);
router.delete('/items/:productId', CartController.removeItem);

export default router;
