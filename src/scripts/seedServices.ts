import mongoose from 'mongoose';
import { Service } from '../models/Service';
import { connectDB } from '../config/db';
import { logger } from '../config/logger';

const defaultServices = [
  { name: 'Corte de Cabello + Peinado', description: 'Corte personalizado y peinado profesional', price: 350, duration: 60, isActive: true },
  { name: 'Tinte Completo', description: 'Aplicación de tinte en todo el cabello con tratamiento', price: 800, duration: 90, isActive: true },
  { name: 'Manicura Gel', description: 'Manicura completa con esmaltado en gel de larga duración', price: 250, duration: 45, isActive: true },
];

export const seedServices = async (): Promise<void> => {
  await connectDB();

  logger.info('Sembrando catálogo de servicios base...');
  for (const s of defaultServices) {
    await Service.updateOne({ name: s.name }, { $set: s }, { upsert: true });
  }

  logger.info('Catálogo de servicios sembrado exitosamente.');
  if (require.main === module) {
    await mongoose.disconnect();
    process.exit(0);
  }
};

if (require.main === module) {
  seedServices().catch((err) => {
    logger.error(`Error sembrando servicios: ${err.message}`);
    process.exit(1);
  });
}
