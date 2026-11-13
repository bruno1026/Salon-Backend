import { Router } from 'express';
import { UserController } from '../controllers/userController';
import { authenticateJWT, checkPermission } from '../middlewares/authMiddleware';

const router: Router = Router();

router.use(authenticateJWT);

router.get('/permissions', checkPermission('admin', 'users'), UserController.getPermissions);
router.get('/', checkPermission('admin', 'users'), UserController.getUsers);
router.post('/', checkPermission('admin', 'users'), UserController.createUser);

router.put('/:id', checkPermission('admin', 'users'), UserController.updateUser);
router.delete('/:id', checkPermission('admin', 'users'), UserController.softDeleteUser);
router.put('/:id/reactivate', checkPermission('admin', 'users'), UserController.reactivateUser);
router.put('/:id/permissions', checkPermission('admin', 'users'), UserController.updateUserPermissions);

router.get('/:id/session', checkPermission('admin', 'users'), UserController.getUserSession);
router.delete('/:id/session', checkPermission('admin', 'users'), UserController.revokeUserSession);

export default router;
