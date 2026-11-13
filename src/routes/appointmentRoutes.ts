import { Router } from 'express';
import { AppointmentController } from '../controllers/appointmentController';
import { authenticateJWT, checkPermission } from '../middlewares/authMiddleware';

const router: Router = Router();

router.use(authenticateJWT);

router.post('/', AppointmentController.create);
router.get('/', AppointmentController.getAppointments);

// Depósitos de apartado
router.post('/:id/deposit/paypal-mock', AppointmentController.confirmDepositPayPalMock);
router.post('/:id/deposit/manual', checkPermission('appointments', 'confirm'), AppointmentController.confirmDepositManual);

// Confirmación y asignación de horario (Staff / Admin)
router.put('/:id/confirm', checkPermission('appointments', 'confirm'), AppointmentController.confirm);

// Marcar No-Show (Staff / Admin)
router.post('/:id/no-show', checkPermission('appointments', 'cancel'), AppointmentController.markNoShow);

// Reagendar y Cancelar
router.put('/:id/reschedule', AppointmentController.reschedule);
router.delete('/:id', AppointmentController.cancel);

export default router;
