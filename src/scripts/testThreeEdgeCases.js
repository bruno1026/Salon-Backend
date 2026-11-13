const { connectDB } = require('../dist/config/db');
const { connectRedis } = require('../dist/config/redis');
const { cartItemExpirationQueue } = require('../dist/jobs/cartItemExpirationWorker');
const ioClient = require('socket.io-client');

const fetch = globalThis.fetch;

async function runThreeEdgeCasesTest() {
  await connectDB();
  await connectRedis();

  console.log('================================================================');
  console.log('=== TEST 1: RESERVA VERDADERAMENTE CONCURRENTE (Promise.all) ===');
  console.log('================================================================');

  // A. Login SuperAdmin
  const loginRes = await fetch('http://localhost:3005/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'leslie@leslie.com', password: 'AppSalon2026!' })
  });
  const loginData = await loginRes.json();
  const token = loginData.accessToken;
  const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

  const catRes = await fetch('http://localhost:3005/api/categories?showInactive=true');
  const catData = await catRes.json();
  const categoryId = catData.categories[0]._id;

  // Crear producto con EXACTAMENTE 1 unidad disponible
  const prodRes = await fetch('http://localhost:3005/api/products', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: `Tinte Edición Limitada Concurrente ${Date.now()}`,
      description: 'Producto único con 1 sola unidad en existencia',
      price: 500,
      stockTotal: 1,
      category: categoryId
    })
  });
  const prodData = await prodRes.json();
  const product = prodData.product;
  console.log(`Producto creado: ${product.name} | Stock Físico: ${product.stockTotal} | Reservados: ${product.reservedStock} | Disponible: 1`);

  console.log('Disparando 2 peticiones HTTP SIMULTÁNEAS EN PARALELO con Promise.all() compitiendo por la única unidad...');

  const [req1, req2] = await Promise.all([
    fetch('http://localhost:3005/api/cart/items', {
      method: 'POST',
      headers,
      body: JSON.stringify({ productId: product._id, quantity: 1 })
    }),
    fetch('http://localhost:3005/api/cart/items', {
      method: 'POST',
      headers,
      body: JSON.stringify({ productId: product._id, quantity: 1 })
    })
  ]);

  const res1Data = await req1.json();
  const res2Data = await req2.json();

  console.log(`Respuesta Petición A: Status ${req1.status} ->`, req1.status === 200 ? res1Data.message : res1Data.error);
  console.log(`Respuesta Petición B: Status ${req2.status} ->`, req2.status === 200 ? res2Data.message : res2Data.error);

  const successCount = (req1.status === 200 ? 1 : 0) + (req2.status === 200 ? 1 : 0);
  const rejectCount = (req1.status === 400 ? 1 : 0) + (req2.status === 400 ? 1 : 0);

  console.log(`\nResultado de Concurrencia Real: ${successCount} exitosa, ${rejectCount} rechazada con stock insuficiente.`);
  if (successCount === 1 && rejectCount === 1) {
    console.log('✅ TEST 1 APROBADO: $expr atómico en MongoDB previno con éxito la condición de carrera bajo concurrencia real.\n');
  } else {
    console.error('❌ TEST 1 FALLÓ: Se detectó sobreventa o fallo de concurrencia.\n');
  }


  console.log('================================================================');
  console.log('=== TEST 2: VERIFICACIÓN DE CANCELACIÓN DE JOB BULLMQ EN CHECKOUT ===');
  console.log('================================================================');

  const userId = loginData.user._id;
  const jobId = `cart-item-${userId}-${product._id}`;

  // 1. Consultar estado del job en BullMQ ANTES del checkout
  let jobBefore = await cartItemExpirationQueue.getJob(jobId);
  console.log(`Job en BullMQ ANTES de checkout [${jobId}]:`, jobBefore ? `ACTIVO (Id: ${jobBefore.id}, Delay: 48h)` : 'NO ENCONTRADO');

  // 2. Procesar Checkout
  const checkoutRes = await fetch('http://localhost:3005/api/orders/checkout', {
    method: 'POST',
    headers,
    body: JSON.stringify({ paymentMethod: 'paypal' })
  });
  const checkoutData = await checkoutRes.json();
  console.log(`Checkout procesado: Ticket #${checkoutData.order.ticketNumber} | Estado: ${checkoutData.order.paymentStatus}`);

  // 3. Consultar estado del job en BullMQ DESPUÉS del checkout
  let jobAfter = await cartItemExpirationQueue.getJob(jobId);
  console.log(`Job en BullMQ DESPUÉS de checkout [${jobId}]:`, jobAfter ? 'AÚN EN COLA (ERROR)' : 'REMOVIDO / NULL');

  if (jobBefore && !jobAfter) {
    console.log('✅ TEST 2 APROBADO: El job de expiración 48h fue removido explícitamente de BullMQ al completar la compra.\n');
  } else {
    console.error('❌ TEST 2 FALLÓ: El job no se canceló adecuadamente.\n');
  }


  console.log('================================================================');
  console.log('=== TEST 3: EMISIÓN Y RECEPCIÓN DEL EVENTO SOCKET.IO stock:out ===');
  console.log('================================================================');

  // Conectar cliente Socket.io y escuchar evento stock:out
  const clientSocket = ioClient('http://localhost:3005', { withCredentials: true });
  let stockOutEventReceived = false;

  clientSocket.on('stock:out', (eventData) => {
    console.log('🔔 EVENTO SOCKET.IO RECIBIDO EN CLIENTE [stock:out]:', eventData);
    stockOutEventReceived = true;
  });

  // Esperar a que conecte el socket
  await new Promise((resolve) => setTimeout(resolve, 1000));

  // Crear otro producto de 1 sola unidad y forzar availableStock a 0 agregándolo al carrito
  const prod2Res = await fetch('http://localhost:3005/api/products', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: `Última Pieza Socket ${Date.now()}`,
      description: 'Producto para forzar evento stock:out',
      price: 200,
      stockTotal: 1,
      category: categoryId
    })
  });
  const prod2Data = await prod2Res.json();
  const product2 = prod2Data.product;

  // Reservar la última unidad disponible
  await fetch('http://localhost:3005/api/cart/items', {
    method: 'POST',
    headers,
    body: JSON.stringify({ productId: product2._id, quantity: 1 })
  });

  // Esperar emisión de socket
  await new Promise((resolve) => setTimeout(resolve, 1500));

  if (stockOutEventReceived) {
    console.log('✅ TEST 3 APROBADO: El evento stock:out fue emitido y recibido exitosamente por el cliente Socket.io.\n');
  } else {
    console.error('❌ TEST 3 FALLÓ: No se recibió el evento stock:out.\n');
  }

  clientSocket.disconnect();
  process.exit(0);
}

runThreeEdgeCasesTest().catch(console.error);
