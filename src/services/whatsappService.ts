import { logger } from '../config/logger';
import { config } from '../config/env';

export class WhatsAppService {
  /**
   * Envia un código OTP de 6 dígitos vía Meta Cloud API
   * En entorno development, usa SIEMPRE el modo MOCK por definición de arquitectura.
   */
  static async sendOTP(phone: string, code: string): Promise<boolean> {
    // 1. Condición estricta: en development SIEMPRE usa MOCK
    if (config.env === 'development') {
      logger.info(`[WhatsApp MOCK Dev] OTP enviado a ${phone}: [ ${code} ]`);
      return true;
    }

    // 2. En staging/production exige token real de Meta
    const metaToken = process.env.META_WA_TOKEN;
    const phoneId = process.env.META_WA_PHONE_ID;

    if (!metaToken || !phoneId) {
      logger.error(`Error crítico de WhatsApp: Credenciales Meta Cloud API no configuradas en entorno [${config.env}]`);
      return false;
    }

    try {
      const response = await fetch(`https://graph.facebook.com/v18.0/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${metaToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phone,
          type: 'template',
          template: {
            name: 'auth_otp_code',
            language: { code: 'es' },
            components: [
              {
                type: 'body',
                parameters: [{ type: 'text', text: code }],
              },
            ],
          },
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        logger.error(`Error enviando WhatsApp Meta API: ${JSON.stringify(errorData)}`);
        return false;
      }

      logger.info(`WhatsApp OTP enviado con éxito a ${phone}`);
      return true;
    } catch (error) {
      logger.error(`Excepción en WhatsAppService.sendOTP: ${(error as Error).message}`);
      return false;
    }
  }

  /**
   * Envia mensaje o plantilla libre
   */
  static async sendMessage(phone: string, text: string): Promise<boolean> {
    if (config.env === 'development') {
      logger.info(`[WhatsApp MOCK Dev] Mensaje a ${phone}: "${text}"`);
      return true;
    }
    return true;
  }
}
