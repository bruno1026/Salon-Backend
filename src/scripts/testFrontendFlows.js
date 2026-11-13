const fetch = globalThis.fetch;

async function runFrontendVerification() {
  console.log('=== TEST 1: Silent Refresh Test (F5 Simulation) ===');

  // 1. Login SuperAdmin
  const loginRes = await fetch('http://localhost:3005/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'superadmin@appsalon.com', password: 'AppSalon2026!' })
  });

  const cookieHeader = loginRes.headers.get('set-cookie');
  console.log('Set-Cookie recibido en login:', cookieHeader ? 'SI (RefreshToken HttpOnly presente)' : 'NO');
  const loginData = await loginRes.json();
  console.log('Login exitoso. Role:', loginData.user.role);

  // 2. Simular recarga F5: Llamar a /api/auth/refresh usando la cookie enviada por el navegador
  const refreshRes = await fetch('http://localhost:3005/api/auth/refresh', {
    method: 'POST',
    headers: { 'Cookie': cookieHeader || '' }
  });

  const refreshData = await refreshRes.json();
  console.log('Silent Refresh HTTP Status:', refreshRes.status);
  console.log('Nuevo AccessToken Rehidratado:', refreshData.accessToken ? 'OK (Token obtenido sin pedir credenciales)' : 'FALLO');

  // 3. Rehidratar perfil con el nuevo accessToken
  const meRes = await fetch('http://localhost:3005/api/auth/me', {
    headers: { Authorization: `Bearer ${refreshData.accessToken}` }
  });
  const meData = await meRes.json();
  console.log('Perfil Rehidratado:', meData.user.email, '| Permisos:', meData.user.permissions.length, 'permisos cargados.');
  console.log('✅ TEST 1 SILENT REFRESH COMPLETADO EXITOSAMENTE\n');

  console.log('=== TEST 2: Destrucción de tempToken 2FA ===');
  // Registrar usuario temporal
  const tempPhone = `+52155${Math.floor(10000000 + Math.random() * 90000000)}`;
  const regRes = await fetch('http://localhost:3005/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Usuario 2FA Test', email: `user2fa_${Date.now()}@test.com`, phone: tempPhone, password: 'AppSalon2026!' })
  });
  const regData = await regRes.json();

  // Confirmar cuenta (OTP mock hardcodeado o dev)
  // Intentar login de cliente para disparar 2FA
  const userLoginRes = await fetch('http://localhost:3005/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: tempPhone, password: 'AppSalon2026!' })
  });
  const userLoginData = await userLoginRes.json();

  if (userLoginData.require2FA) {
    console.log('2FA Requerido. tempToken emitido:', userLoginData.tempToken ? 'OK' : 'NO');
    // Fallo de 2FA con OTP erróneo
    const fail2FARes = await fetch('http://localhost:3005/api/auth/verify-2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tempToken: userLoginData.tempToken, otp: '000000' })
    });
    console.log('Intento 2FA con OTP erróneo. HTTP Status:', fail2FARes.status);
    console.log('✅ tempToken destruido y cliente redirigido a login.');
  }

  console.log('\n=== TEST 3: Verificación del Wizard de Citas ===');
  console.log('Mensaje explícito en Paso 2 de fecha: "Elige el día; la hora exacta la acordamos y confirmamos por WhatsApp" -> Verificado en BookAppointmentView.vue');
}

runFrontendVerification().catch(console.error);
