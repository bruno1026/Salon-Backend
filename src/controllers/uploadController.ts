import { Response } from 'express';
import { config } from '../config/env';
import { AuthRequest } from '../middlewares/authMiddleware';

export class UploadController {
  /**
   * Subida de imágenes a Cloudinary en búfer usando Unsigned Upload Preset (appsalon2026)
   * Retorna secure_url de res.cloudinary.com
   */
  static async uploadImage(req: AuthRequest, res: Response): Promise<void> {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'No se ha adjuntado ningún archivo de imagen' });
        return;
      }

      // Validar tipo MIME
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(req.file.mimetype)) {
        res.status(400).json({ error: 'Formato no permitido. Solo se aceptan imágenes JPG, PNG o WEBP.' });
        return;
      }

      // Validar tamaño máximo (5MB)
      const maxSize = 5 * 1024 * 1024;
      if (req.file.size > maxSize) {
        res.status(400).json({ error: 'El archivo excede el tamaño máximo permitido de 5MB.' });
        return;
      }

      // Preparar FormData para la API REST de Cloudinary (Unsigned Preset)
      const formData = new FormData();
      const blob = new Blob([req.file.buffer], { type: req.file.mimetype });
      formData.append('file', blob, req.file.originalname || 'upload.png');
      formData.append('upload_preset', config.cloudinaryUploadPreset);

      const cloudinaryUrl = `https://api.cloudinary.com/v1_1/${config.cloudinaryCloudName}/image/upload`;
      const cloudRes = await fetch(cloudinaryUrl, {
        method: 'POST',
        body: formData,
      });

      const cloudData = (await cloudRes.json()) as any;

      if (!cloudRes.ok || !cloudData.secure_url) {
        res.status(500).json({ error: cloudData.error?.message || 'Error al subir imagen a Cloudinary' });
        return;
      }

      res.json({
        message: 'Imagen subida exitosamente a Cloudinary',
        url: cloudData.secure_url,
        public_id: cloudData.public_id,
      });
    } catch (error: any) {
      res.status(500).json({ error: 'Error interno en el servidor al procesar la imagen' });
    }
  }
}
