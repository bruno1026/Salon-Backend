import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { connectDB } from '../config/db';
import { logger } from '../config/logger';

export const seedSuperadmin = async (): Promise<void> => {
  const isForce = process.argv.includes('--force');
  const envName = process.env.NODE_ENV || 'development';

  if (envName !== 'development' && !isForce) {
    logger.error(
      `Acción bloqueada: seedSuperadmin sólo puede ejecutarse en entorno 'development' (NODE_ENV actual: [${envName}]). Para forzar la ejecución en staging/production, pasa el flag --force.`
    );
    if (require.main === module) {
      process.exit(1);
    }
    return;
  }

  await connectDB();

  const superadminEmail = process.env.SUPERADMIN_EMAIL || 'superadmin@appsalon.com';
  const superadminPhone = process.env.SUPERADMIN_PHONE || '+5215500000000';
  const superadminPassword = process.env.SUPERADMIN_PASSWORD || 'AppSalon2026!';

  const existing = await User.findOne({ role: 'superadmin' });
  if (existing) {
    logger.info(`SuperAdmin ya existe (${existing.email}). Omite creación.`);
    if (require.main === module) {
      await mongoose.disconnect();
      process.exit(0);
    }
    return;
  }

  const hashedPassword = await bcrypt.hash(superadminPassword, 12);

  const superadmin = await User.create({
    name: 'SuperAdmin Principal',
    email: superadminEmail.toLowerCase(),
    phone: superadminPhone,
    password: hashedPassword,
    role: 'superadmin',
    twoFactorEnabled: false,
    twoFactorMethod: 'whatsapp',
    verified: true,
  });

  logger.info(`SuperAdmin creado exitosamente con email: ${superadmin.email}`);
  if (require.main === module) {
    await mongoose.disconnect();
    process.exit(0);
  }
};

if (require.main === module) {
  seedSuperadmin().catch((err) => {
    logger.error(`Error creando SuperAdmin: ${err.message}`);
    process.exit(1);
  });
}
