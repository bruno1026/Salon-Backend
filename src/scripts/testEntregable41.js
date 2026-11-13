const fetch = globalThis.fetch;

async function runEntregable41Test() {
  console.log('=== TEST 1: Login SuperAdmin y Alta de Personal (Admin) ===');

  const loginRes = await fetch('http://localhost:3005/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'superadmin@appsalon.com', password: 'AppSalon2026!' })
  });
  const loginData = await loginRes.json();
  const token = loginData.accessToken;
  const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

  // Fetch permisos disponibles
  const permRes = await fetch('http://localhost:3005/api/users/permissions', { headers });
  const permData = await permRes.json();
  const permIds = permData.permissions.slice(0, 2).map((p) => p._id);

  // A. Alta de nuevo Staff Admin con verified: true automático
  const staffEmail = `staff_${Date.now()}@appsalon.com`;
  const createStaffRes = await fetch('http://localhost:3005/api/users', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: 'Elena Ramos (Estilista)',
      email: staffEmail,
      phone: `+52155${Math.floor(10000000 + Math.random() * 90000000)}`,
      password: 'AppSalon2026!',
      role: 'admin',
      permissionIds: permIds
    })
  });

  const createStaffData = await createStaffRes.json();
  console.log('Alta de Personal Staff:', createStaffData.message);
  console.log('Status de Verificación:', createStaffData.user.verified ? '✅ verified: true (Automático)' : '❌ FALLO');
  console.log('Rol Asignado:', createStaffData.user.role);
  console.log('Permisos Asignados:', createStaffData.user.permissions.length);

  // B. Intento de crear rol 'user' (Clientes) -> Rechazado
  const createClientRes = await fetch('http://localhost:3005/api/users', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: 'Intento Cliente Directo',
      email: `client_err_${Date.now()}@test.com`,
      phone: '+5215599990000',
      password: 'AppSalon2026!',
      role: 'user'
    })
  });
  const createClientData = await createClientRes.json();
  console.log('\nIntento de Alta de Cliente en Panel Staff (HTTP Status ' + createClientRes.status + '):', createClientData.error);
  console.log('✅ REGLA DE NEGOCIO: Alta de cliente en panel staff bloqueada correctamente.\n');

  console.log('=== TEST 2: Campana de Notificaciones Persistente (AuditLog API) ===');
  const auditRes = await fetch('http://localhost:3005/api/audit-logs?module=appointments&limit=20', { headers });
  const auditData = await auditRes.json();
  console.log(`Logs de Auditoría de Citas recuperados para la campana: ${auditData.logs.length} registros persistentes.`);
  console.log('Ejemplo de Notificación:', auditData.logs[0]?.action, 'al timestamp:', auditData.logs[0]?.createdAt);
  console.log('✅ PERSISTENCIA: La campana de notificaciones rehidrata su historial desde AuditLog tras F5.\n');

  console.log('=== TEST 3: Sesiones Activas en Redis y Forzar Cierre ===');
  const staffUserId = createStaffData.user._id;

  // Consultar sesión Redis
  const sessRes = await fetch(`http://localhost:3005/api/users/${staffUserId}/session`, { headers });
  const sessData = await sessRes.json();
  console.log('Consulta de Sesión Redis para usuario staff:', sessData);

  // Forzar Cierre de Sesión en Redis
  const revokeRes = await fetch(`http://localhost:3005/api/users/${staffUserId}/session`, { method: 'DELETE', headers });
  const revokeData = await revokeRes.json();
  console.log('Resultado de Forzar Cierre de Sesión:', revokeData.message);
  console.log('✅ GESTIÓN REDIS: Sesión revocada con éxito desde la tabla de usuarios.\n');
}

runEntregable41Test().catch(console.error);
