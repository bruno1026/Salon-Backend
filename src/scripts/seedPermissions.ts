import mongoose from 'mongoose';
import { Permission } from '../models/Permission';
import { connectDB } from '../config/db';
import { logger } from '../config/logger';

const defaultPermissions = [
  // Citas
  { module: 'appointments', action: 'view', description: 'Ver todas las citas y calendario' },
  { module: 'appointments', action: 'create', description: 'Crear citas directas con hora asignada' },
  { module: 'appointments', action: 'confirm', description: 'Aceptar y confirmar solicitudes de citas' },
  { module: 'appointments', action: 'cancel', description: 'Cancelar o reagendar citas' },
  { module: 'appointments', action: 'assign', description: 'Asignar horario a cita solicitada' },

  // Productos / Inventario
  { module: 'products', action: 'view', description: 'Ver catálogo e inventario de productos' },
  { module: 'products', action: 'create', description: 'Crear nuevos productos' },
  { module: 'products', action: 'edit', description: 'Editar información de productos' },
  { module: 'products', action: 'delete', description: 'Desactivar o eliminar productos' },
  { module: 'products', action: 'manage_offers', description: 'Crear y administrar ofertas con vigencia' },

  // Ventas / Órdenes
  { module: 'orders', action: 'view', description: 'Ver submódulo de ventas y métricas' },
  { module: 'orders', action: 'confirm_payment', description: 'Confirmar pagos en tienda y actualizar órdenes' },

  // Publicidad / Landing
  { module: 'landing', action: 'edit', description: 'Editar fotos, videos y contenido de landing' },

  // Reportes
  { module: 'reports', action: 'view', description: 'Ver reportes de ventas e ingresos' },

  // Admin
  { module: 'admin', action: 'users', description: 'Gestionar usuarios y personal' },
  { module: 'admin', action: 'permissions', description: 'Asignar permisos a administradores' },
  { module: 'admin', action: 'sessions', description: 'Ver y forzar cierre de sesiones activas' },
];

export const seedPermissions = async (): Promise<void> => {
  await connectDB();

  logger.info('Sembrando catálogo de permisos base...');
  for (const perm of defaultPermissions) {
    await Permission.updateOne(
      { module: perm.module, action: perm.action },
      { $set: perm },
      { upsert: true }
    );
  }

  logger.info('Catálogo de permisos sembrado exitosamente.');
  if (require.main === module) {
    await mongoose.disconnect();
    process.exit(0);
  }
};

if (require.main === module) {
  seedPermissions().catch((err) => {
    logger.error(`Error sembrando permisos: ${err.message}`);
    process.exit(1);
  });
}
