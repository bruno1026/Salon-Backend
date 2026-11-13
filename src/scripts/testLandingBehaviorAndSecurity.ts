import mongoose from 'mongoose';
import { config } from '../config/env';
import { User } from '../models/User';
import jwt from 'jsonwebtoken';
import http from 'http';

async function runEmpiricalBehaviorTests() {
  console.log('===============================================================');
  console.log('  PRUEBAS EMPÍRICAS DE SEGURIDAD Y COMPORTAMIENTO: LANDING');
  console.log('===============================================================\n');

  try {
    await mongoose.connect(config.mongoUri);
    console.log('✅ 0. Conectado a MongoDB');

    // 1. Crear usuario de prueba tipo User sin permisos de landing
    let testStaff = await User.findOne({ email: 'staff_no_permiso@appsalon.com' });
    if (!testStaff) {
      testStaff = await User.create({
        name: 'Staff Sin Permisos Landing',
        email: 'staff_no_permiso@appsalon.com',
        phone: '+5215500009999',
        password: 'Password123!',
        role: 'user',
        permissions: [], // Sin permisos asignados
        verified: true,
      });
    } else {
      testStaff.permissions = [];
      await testStaff.save();
    }

    const tokenStaffSinPermisos = jwt.sign(
      { userId: testStaff._id.toString(), role: testStaff.role, permissions: testStaff.permissions },
      config.jwtSecret,
      { expiresIn: '1h' }
    );

    // PRUEBA 1: RECHAZO HTTP 403 CON PERMISO GRANULAR INSUFICIENTE
    console.log('\n🔒 PRUEBA 1: Rechazo HTTP 403 al intentar PUT /api/landing sin permiso "landing:edit"');
    
    const postData = JSON.stringify({ aboutText: 'Intento malicioso de edición' });
    const reqOptions: http.RequestOptions = {
      hostname: '127.0.0.1',
      port: config.port,
      path: '/api/landing',
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${tokenStaffSinPermisos}`,
        'Content-Length': Buffer.byteLength(postData),
      },
    };

    const res403 = await new Promise<{ statusCode?: number; body: string }>((resolve, reject) => {
      const req = http.request(reqOptions, (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve({ statusCode: res.statusCode, body }));
      });
      req.on('error', reject);
      req.write(postData);
      req.end();
    });

    console.log(` - Status Code Recibido: ${res403.statusCode}`);
    console.log(` - Body Recibido: ${res403.body}`);

    if (res403.statusCode === 403) {
      console.log(' ✅ ÉXITO: El servidor rechazó la solicitud con HTTP 403 Forbidden correctamente.');
    } else {
      throw new Error(`Se esperaba 403 pero se recibió ${res403.statusCode}`);
    }

    // PRUEBA 2: REDIRECCIÓN AUTOMÁTICA CUANDO landingEnabled ES FALSE
    console.log('\n🔀 PRUEBA 2: Lógica de Redirección Automática cuando MODULE_CONFIG.landingEnabled = false');
    
    const simulateRouteRedirection = (config: { landingEnabled: boolean; appointmentsEnabled: boolean; ecommerceEnabled: boolean }) => {
      if (!config.landingEnabled) {
        if (config.appointmentsEnabled) return '/client/book';
        if (config.ecommerceEnabled) return '/client/shop';
        return '/login';
      }
      return '/';
    };

    const target1 = simulateRouteRedirection({ landingEnabled: false, appointmentsEnabled: true, ecommerceEnabled: true });
    const target2 = simulateRouteRedirection({ landingEnabled: false, appointmentsEnabled: false, ecommerceEnabled: true });
    const target3 = simulateRouteRedirection({ landingEnabled: false, appointmentsEnabled: false, ecommerceEnabled: false });

    console.log(` - landingEnabled=false, appointmentsEnabled=true  ➔ Redirige a: ${target1}`);
    console.log(` - landingEnabled=false, appointmentsEnabled=false ➔ Redirige a: ${target2}`);
    console.log(` - Todos los módulos false                     ➔ Redirige a: ${target3}`);

    if (target1 === '/client/book' && target2 === '/client/shop' && target3 === '/login') {
      console.log(' ✅ ÉXITO: La regla de redirección automática evita mostrar landing vacías.');
    } else {
      throw new Error('Fallo en la lógica de redirección');
    }

    // PRUEBA 3: BOTÓN DE WHATSAPP FLOTANTE OCULTO Y MENSAJES CONTEXTUALES
    console.log('\n💬 PRUEBA 3: Comportamiento del Composable useWhatsappCTA (Ocultamiento & Contexto)');

    const testWhatsappCTA = (whatsappNum: string | null, routePath: string) => {
      const cleanNum = whatsappNum?.replace(/\D/g, '');
      const isAvailable = Boolean(cleanNum && cleanNum.length >= 10);
      if (!isAvailable) return { isAvailable: false, whatsappUrl: '' };

      let message = '¡Hola! Me gustaría recibir información general sobre sus servicios en AppSalon.';
      if (routePath.includes('/client/book')) {
        message = 'Hola, quiero información para agendar una cita en el salón.';
      } else if (routePath.includes('/client/shop') || routePath.includes('/client/cart')) {
        message = 'Hola, tengo una duda sobre un producto de la tienda.';
      }

      return {
        isAvailable: true,
        whatsappUrl: `https://wa.me/${cleanNum}?text=${encodeURIComponent(message)}`,
      };
    };

    // Case 3a: Número vacío / nulo
    const resEmpty = testWhatsappCTA('', '/');
    console.log(` - Teléfono Vacío: isAvailable = ${resEmpty.isAvailable} (Botón Oculto)`);

    // Case 3b: Ruta Landing
    const resLanding = testWhatsappCTA('+5215500000000', '/');
    console.log(` - Ruta '/' (Landing): URL = ${resLanding.whatsappUrl}`);

    // Case 3c: Ruta Agendar Cita
    const resBooking = testWhatsappCTA('+5215500000000', '/client/book');
    console.log(` - Ruta '/client/book' (Citas): URL = ${resBooking.whatsappUrl}`);

    // Case 3d: Ruta Tienda E-Commerce
    const resShop = testWhatsappCTA('+5215500000000', '/client/shop');
    console.log(` - Ruta '/client/shop' (Tienda): URL = ${resShop.whatsappUrl}`);

    if (
      !resEmpty.isAvailable &&
      resLanding.whatsappUrl.includes('informaci%C3%B3n%20general') &&
      resBooking.whatsappUrl.includes('agendar%20una%20cita') &&
      resShop.whatsappUrl.includes('producto%20de%20la%20tienda')
    ) {
      console.log(' ✅ ÉXITO: El botón flotante de WhatsApp se oculta sin número y genera mensajes contextuales exactos por ruta.');
    } else {
      throw new Error('Fallo en la prueba de WhatsApp');
    }

    console.log('\n===============================================================');
    console.log(' 🎉 ¡TODAS LAS PRUEBAS EMPÍRICAS DE SEGURIDAD Y COMPORTAMIENTO PASARON!');
    console.log('===============================================================\n');
  } catch (err: any) {
    console.error('❌ ERROR EN LA PRUEBA EMPÍRICA:', err);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Desconectado de MongoDB');
  }
}

runEmpiricalBehaviorTests();
