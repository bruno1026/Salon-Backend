import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { UploadController } from '../controllers/uploadController';
import { authenticateJWT, checkPermission } from '../middlewares/authMiddleware';

const router: Router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

router.use(authenticateJWT);

router.post(
  '/image',
  checkPermission('admin', 'services'),
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('image')(req, res, (err: any) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({ error: 'El archivo excede el tamaño máximo permitido de 5MB.' });
          return;
        }
        res.status(400).json({ error: `Error de carga de archivo: ${err.message}` });
        return;
      } else if (err) {
        res.status(500).json({ error: 'Error interno procesando la imagen' });
        return;
      }
      next();
    });
  },
  UploadController.uploadImage
);

export default router;
