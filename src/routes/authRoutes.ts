import { Router } from 'express';
import { AuthController } from '../controllers/authController';
import { authenticateJWT } from '../middlewares/authMiddleware';
import { loginRateLimiter, verify2FARateLimiter, registerRateLimiter, forgotPasswordRateLimiter } from '../middlewares/rateLimiter';

const router: Router = Router();

router.post('/register', registerRateLimiter, AuthController.register);
router.post('/verify-account', AuthController.verifyAccount);
router.post('/login', loginRateLimiter, AuthController.login);
router.post('/verify-2fa', verify2FARateLimiter, AuthController.verify2FA);
router.post('/refresh', AuthController.refresh);
router.post('/forgot-password', forgotPasswordRateLimiter, AuthController.forgotPassword);
router.post('/reset-password', AuthController.resetPassword);

// Protected routes
router.post('/logout', authenticateJWT, AuthController.logout);
router.get('/me', authenticateJWT, AuthController.me);
router.put('/profile', authenticateJWT, AuthController.updateProfile);
router.put('/change-password', authenticateJWT, AuthController.changePassword);

export default router;
