import mongoose from 'mongoose';
import { config } from '../config/env';
import { LandingService } from '../services/landingService';
import { User } from '../models/User';

async function runLandingAPITest() {
  console.log('=== TEST DE INTEGRACIÓN: MÓDULO DE LANDING / PUBLICIDAD ===\n');

  try {
    await mongoose.connect(config.mongoUri);
    console.log('✅ Conectado a MongoDB');

    // 1. Probar obtención singleton
    const content = await LandingService.getLandingContent();
    console.log('✅ Contenido singleton obtenido/inicializado:');
    console.log(` - Hero Slides: ${content.heroSlides.length}`);
    console.log(` - Años trayectoria: ${content.statsYears}`);
    console.log(` - Clientes satisfechos: ${content.statsClients}`);
    console.log(` - Galería Trabajo: ${content.workGallery.length}`);
    console.log(` - Galería Instalaciones: ${content.facilityGallery.length}`);
    console.log(` - Dirección: ${content.address}`);

    // 2. Probar actualización
    const superadmin = await User.findOne({ role: 'superadmin' });
    if (!superadmin) throw new Error('No se encontró superadmin');

    const updated = await LandingService.updateLandingContent(
      {
        aboutText: 'Texto sobre nosotros actualizado exitosamente durante prueba de integración.',
        statsYears: 15,
        statsClients: 4000,
      },
      superadmin._id.toString()
    );

    console.log('\n✅ Contenido singleton actualizado exitosamente:');
    console.log(` - Texto actualizado: "${updated.aboutText}"`);
    console.log(` - Nuevos Años: ${updated.statsYears}`);
    console.log(` - Nuevos Clientes: ${updated.statsClients}`);

    console.log('\n🎉 ¡TODAS LAS PRUEBAS DEL MÓDULO DE LANDING / PUBLICIDAD PASARON CON ÉXITO!');
  } catch (err: any) {
    console.error('❌ Error en la prueba:', err);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Desconectado de MongoDB');
  }
}

runLandingAPITest();
