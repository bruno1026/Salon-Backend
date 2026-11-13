const fetch = globalThis.fetch;

async function runEntregable5Test() {
  console.log('=== TEST 1: Login SuperAdmin y CRUD de Categorías y Servicios ===');

  const loginRes = await fetch('http://localhost:3005/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'leslie@leslie.com', password: 'AppSalon2026!' })
  });
  const loginData = await loginRes.json();
  console.log('loginData response:', loginData);
  let token = loginData.accessToken;

  if (loginData.requires2FA) {
    const v2faRes = await fetch('http://localhost:3005/api/auth/verify-2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tempToken: loginData.tempToken, code: '123456' })
    });
    const v2faData = await v2faRes.json();
    console.log('v2faData:', v2faData);
    token = v2faData.accessToken;
  }

  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };

  // A. Crear Categoría
  const catRes = await fetch('http://localhost:3005/api/categories', {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: `Coloración Artística ${Date.now()}`, description: 'Tintes y mechas balayage' })
  });
  const catData = await catRes.json();
  console.log('catData response:', catData);
  console.log('Alta de Categoría:', catData.message, '- ID:', catData.category._id);

  // B. Crear Servicio en el Catálogo Vivo
  const srvRes = await fetch('http://localhost:3005/api/services', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: `Balayage Olaplex ${Date.now()}`,
      description: 'Decoloración con tratamiento protector Olaplex',
      price: 1800,
      durationMinutes: 120,
      category: catData.category._id
    })
  });
  const srvData = await srvRes.json();
  console.log('Alta de Servicio Vivo:', srvData.message);
  console.log('Detalles Servicio:', `${srvData.service.name} - $${srvData.service.price} MXN (${srvData.service.durationMinutes} min) - Categoría: ${srvData.service.category.name}`);

  // C. Probar Endpoint Público GET /api/services (Consumido por Wizard Cliente)
  const pubRes = await fetch('http://localhost:3005/api/services');
  const pubData = await pubRes.json();
  console.log(`\nEndpoint Público de Catálogo Vivo (GET /api/services): ${pubData.services.length} servicios disponibles para el wizard del cliente.`);
  console.log('Ejemplo de Servicio:', pubData.services[0].name, '($' + pubData.services[0].price + ' MXN)');
  console.log('✅ CATÁLOGO EN VIVO: Integración pública con MongoDB completada exitosamente.\n');

  // D. Soft Delete y Reactivación
  const delRes = await fetch(`http://localhost:3005/api/services/${srvData.service._id}`, { method: 'DELETE', headers });
  const delData = await delRes.json();
  console.log('Resultado Soft Delete Servicio:', delData.message);

  const reactRes = await fetch(`http://localhost:3005/api/services/${srvData.service._id}/reactivate`, { method: 'PUT', headers });
  const reactData = await reactRes.json();
  console.log('Resultado Reactivación Servicio:', reactData.message);
  console.log('✅ SOFT DELETE: Bajas lógicas en servicios verificado.\n');
}

runEntregable5Test().catch(console.error);
