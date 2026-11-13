import { connectDB } from '../config/db';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { Service } from '../models/Service';

async function cleanTestData() {
  await connectDB();
  console.log('=== Limpiando datos de prueba con timestamps en MongoDB ===');

  const catResult = await Category.deleteMany({
    $or: [
      { name: { $regex: /\d{10,}/ } },
      { slug: { $regex: /\d{10,}/ } }
    ]
  });
  console.log(`Categorías de prueba eliminadas: ${catResult.deletedCount}`);

  const prodResult = await Product.deleteMany({
    name: { $regex: /\d{10,}/ }
  });
  console.log(`Productos de prueba eliminados: ${prodResult.deletedCount}`);

  const srvResult = await Service.deleteMany({
    name: { $regex: /\d{10,}/ }
  });
  console.log(`Servicios de prueba eliminados: ${srvResult.deletedCount}`);

  // Asegurar al menos 1 categoría por defecto para Servicios y 1 para Productos
  let serviceCat = await Category.findOne({ type: 'service', isActive: true });
  if (!serviceCat) {
    serviceCat = await Category.create({
      name: 'Estilo & Peinado',
      slug: 'estilo-y-peinado',
      description: 'Cortes, peinados y tratamientos capilares',
      type: 'service',
      isActive: true,
    });
    console.log('Categoría por defecto de servicios creada:', serviceCat.name);
  } else {
    serviceCat.type = 'service';
    await serviceCat.save();
  }

  let productCat = await Category.findOne({ type: 'product', isActive: true });
  if (!productCat) {
    productCat = await Category.create({
      name: 'Esmaltes & Cuidado de Uñas',
      slug: 'esmaltes-y-cuidado-de-unas',
      description: 'Esmaltes en gel, limas y tratamientos de uñas',
      type: 'product',
      isActive: true,
    });
    console.log('Categoría por defecto de productos creada:', productCat.name);
  }

  console.log('✅ Base de Datos limpiada exitosamente.');
  process.exit(0);
}

cleanTestData().catch(console.error);
