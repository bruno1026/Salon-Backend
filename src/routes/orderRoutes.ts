import { Router } from 'express';
import { OrderController } from '../controllers/orderController';
import { authenticateJWT, optionalAuthenticateJWT, checkPermission } from '../middlewares/authMiddleware';

const router: Router = Router();

// Checkout público / opcional (permite compra a invitados y usuarios logueados)
router.post('/checkout', optionalAuthenticateJWT, OrderController.checkout);

// Rutas protegidas exclusivas para staff y administradores
router.use(authenticateJWT);
router.get('/', checkPermission('orders', 'view'), OrderController.getOrders);
router.put('/:id/confirm-payment', checkPermission('orders', 'confirm_payment'), OrderController.confirmPaymentInStore);

export default router;
