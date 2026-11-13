import { LandingContent, ILandingContent } from '../models/LandingContent';
import { AuditService } from './auditService';

export class LandingService {
  /**
   * Obtiene o inicializa el contenido singleton de la landing page
   */
  static async getLandingContent(): Promise<ILandingContent> {
    let content = await LandingContent.findOne();
    if (!content) {
      content = await LandingContent.create({
        heroSlides: [
          {
            mediaUrl: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1600&q=80',
            mediaType: 'image',
            eyebrowText: 'Bienvenida a tu espacio de belleza',
            heading: 'Estilo, Arte & Elegancia en Cada Detalle',
            order: 0,
          },
          {
            mediaUrl: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1600&q=80',
            mediaType: 'image',
            eyebrowText: 'Especialistas Certificadas',
            heading: 'Transformaciones Increíbles & Coloración',
            order: 1,
          },
        ],
        aboutText: 'En AppSalon combinamos pasión, vanguardia y técnicas de alta calidad para ofrecerte experiencias únicas de estilo, cuidado capilar y spa.',
        statsYears: 12,
        statsClients: 3500,
        workGallery: [
          { mediaUrl: 'https://images.unsplash.com/photo-1562322140-8baeececf3df?auto=format&fit=crop&w=800&q=80', mediaType: 'image', order: 0 },
          { mediaUrl: 'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?auto=format&fit=crop&w=800&q=80', mediaType: 'image', order: 1 },
          { mediaUrl: 'https://images.unsplash.com/photo-1527799820374-dcf8d9d4a388?auto=format&fit=crop&w=800&q=80', mediaType: 'image', order: 2 },
          { mediaUrl: 'https://images.unsplash.com/photo-1607779097040-26e80aa78e66?auto=format&fit=crop&w=800&q=80', mediaType: 'image', order: 3 },
        ],
        facilityGallery: [
          { mediaUrl: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1200&q=80', mediaType: 'image', order: 0 },
          { mediaUrl: 'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1200&q=80', mediaType: 'image', order: 1 },
        ],
        whyChooseUsText: 'Atención personalizada, productos de marcas líderes en el mercado y un ambiente relajante diseñado para tu descanso.',
        socialGridImages: [
          { mediaUrl: 'https://images.unsplash.com/photo-1516975080664-ed2fc6a32937?auto=format&fit=crop&w=600&q=80', mediaType: 'image', order: 0 },
          { mediaUrl: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=600&q=80', mediaType: 'image', order: 1 },
          { mediaUrl: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=600&q=80', mediaType: 'image', order: 2 },
          { mediaUrl: 'https://images.unsplash.com/photo-1527799820374-dcf8d9d4a388?auto=format&fit=crop&w=600&q=80', mediaType: 'image', order: 3 },
        ],
        address: 'Av. Insurgentes Sur 1458, Col. Del Valle, CDMX',
        hours: 'Lunes a Sábado: 9:00 AM - 8:00 PM',
        phones: ['+52 55 1234 5678', '+52 55 8765 4321'],
        socialLinks: {
          instagram: 'https://instagram.com',
          facebook: 'https://facebook.com',
          tiktok: 'https://tiktok.com',
          youtube: '',
          pinterest: '',
        },
      });
    }
    return content;
  }

  /**
   * Actualiza el contenido singleton de la landing page
   */
  static async updateLandingContent(data: Partial<ILandingContent>, userId?: string): Promise<ILandingContent> {
    let content = await LandingContent.findOne();
    if (!content) {
      content = new LandingContent(data);
    } else {
      Object.assign(content, data);
    }
    await content.save();

    if (userId) {
      await AuditService.record({
        userId,
        action: 'user_edited',
        module: 'landing',
        severity: 'info',
        metadata: { updatedFields: Object.keys(data) },
      });
    }

    return content;
  }
}
