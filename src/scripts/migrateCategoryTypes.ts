import { connectDB } from '../config/db';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { Service } from '../models/Service';

async function migrateCategoryTypes() {
  await connectDB();
  console.log('=== MIGRAVISIÓN Y CORRECCIÓN DE TIPOS DE CATEGORÍAS EN MONGODB ===');

  // 1. Identificar categorías usadas por Productos y actualizarlas a type: 'product'
  const products = await Product.find().populate('category');
  let productCatsUpdated = 0;

  for (const prod of products) {
    if (prod.category) {
      const catId = (prod.category as any)._id || prod.category;
      const cat = await Category.findById(catId);
      if (cat && cat.type !== 'product') {
        cat.type = 'product';
        await cat.save();
        productCatsUpdated++;
        console.log(`Categoría "${cat.name}" [ID: ${cat._id}] actualizada a type: 'product' por asociación con producto "${prod.name}"`);
      }
    }
  }

  // 2. Identificar categorías usadas por Servicios y actualizarlas a type: 'service'
  const services = await Service.find().populate('category');
  let serviceCatsUpdated = 0;

  for (const srv of services) {
    if (srv.category) {
      const catId = (srv.category as any)._id || srv.category;
      const cat = await Category.findById(catId);
      if (cat && cat.type !== 'service') {
        cat.type = 'service';
        await cat.save();
        serviceCatsUpdated++;
        console.log(`Categoría "${cat.name}" [ID: ${cat._id}] actualizada a type: 'service' por asociación con servicio "${srv.name}"`);
      }
    }
  }

  // 3. Garantizar categorías activas por defecto
  let defaultProdCat = await Category.findOne({ type: 'product', isActive: true });
  if (!defaultProdCat) {
    defaultProdCat = await Category.create({
      name: 'Esmaltes & Cuidado de Uñas',
      slug: 'esmaltes-y-cuidado-de-unas',
      description: 'Esmaltes en gel, limas y insumos de manicura',
      type: 'product',
      isActive: true,
    });
    console.log('Categoría por defecto de productos creada:', defaultProdCat.name);
  }

  let defaultServCat = await Category.findOne({ type: 'service', isActive: true });
  if (!defaultServCat) {
    defaultServCat = await Category.create({
      name: 'Estilo & Peinado',
      slug: 'estilo-y-peinado',
      description: 'Cortes, peinados y coloración',
      type: 'service',
      isActive: true,
    });
    console.log('Categoría por defecto de servicios creada:', defaultServCat.name);
  }

  // 4. Asignar categoría por defecto a productos sin categoría válida
  const unassignedProducts = await Product.find({ $or: [{ category: { $exists: false } }, { category: null }] });
  for (const p of unassignedProducts) {
    p.category = defaultProdCat._id as any;
    await p.save();
    console.log(`Producto "${p.name}" reasignado a la categoría de producto "${defaultProdCat.name}"`);
  }

  console.log(`\nResumen de Migración: ${productCatsUpdated} categorías de productos actualizadas, ${serviceCatsUpdated} categorías de servicios actualizadas.`);
  console.log('✅ MIGRAVISIÓN DE CATEGORÍAS COMPLETADA EXITOSAMENTE.');
  process.exit(0);
}

migrateCategoryTypes().catch(console.error);
