import mongoose from 'mongoose';
import { User } from '../models/User';
import { Permission } from '../models/Permission';
import { connectDB } from '../config/db';
import { logger } from '../config/logger';

export const migrateProductOrderPermissions = async (): Promise<void> => {
  await connectDB();

  logger.info('Iniciando migración segura de permisos para Productos y Ventas...');

  // 1. Obtener/Asegurar IDs de los nuevos permisos
  const targetPermDefs = [
    { module: 'products', action: 'view', description: 'Ver catálogo e inventario de productos' },
    { module: 'products', action: 'create', description: 'Crear nuevos productos' },
    { module: 'products', action: 'edit', description: 'Editar información de productos' },
    { module: 'products', action: 'delete', description: 'Desactivar o eliminar productos' },
    { module: 'products', action: 'manage_offers', description: 'Crear y administrar ofertas con vigencia' },
    { module: 'orders', action: 'view', description: 'Ver submódulo de ventas y métricas' },
    { module: 'orders', action: 'confirm_payment', description: 'Confirmar pagos en tienda y actualizar órdenes' },
  ];

  const targetPermIds: mongoose.Types.ObjectId[] = [];

  for (const def of targetPermDefs) {
    let perm = await Permission.findOne({ module: def.module, action: def.action });
    if (!perm) {
      perm = await Permission.create(def);
    }
    targetPermIds.push(perm._id as mongoose.Types.ObjectId);
  }

  // 2. Buscar permisos antiguos relevantes (ej. admin:services, ecommerce:manage, ecommerce:view, services:view)
  const legacyPerms = await Permission.find({
    $or: [
      { module: 'admin', action: 'services' },
      { module: 'services', action: 'view' },
      { module: 'ecommerce', action: 'manage' },
      { module: 'ecommerce', action: 'view' },
    ],
  });

  const legacyPermIds = legacyPerms.map((p) => p._id.toString());

  // 3. Buscar usuarios administradores
  const admins = await User.find({ role: 'admin' });
  let migratedCount = 0;

  for (const admin of admins) {
    const userPermStringIds = admin.permissions.map((p: any) => p.toString());
    const hasLegacyPerm = userPermStringIds.some((id) => legacyPermIds.includes(id));

    // Si tiene un permiso antiguo o si no tenía permisos configurados, migrarle los permisos equivalentes
    if (hasLegacyPerm || userPermStringIds.length === 0) {
      let modified = false;
      for (const newId of targetPermIds) {
        if (!userPermStringIds.includes(newId.toString())) {
          admin.permissions.push(newId);
          modified = true;
        }
      }
      if (modified) {
        await admin.save();
        migratedCount++;
        logger.info(`Permisos migrados exitosamente para Admin: ${admin.email}`);
      }
    }
  }

  logger.info(`Migración completada. Total de cuentas Admin actualizadas: ${migratedCount}`);

  if (require.main === module) {
    await mongoose.disconnect();
    process.exit(0);
  }
};

if (require.main === module) {
  migrateProductOrderPermissions().catch((err) => {
    logger.error(`Error en migración de permisos: ${err.message}`);
    process.exit(1);
  });
}
