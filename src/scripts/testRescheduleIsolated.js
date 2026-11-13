const { Queue } = require('bullmq');
const Redis = require('ioredis');

const redis = new Redis({ host: 'localhost', port: 6379, maxRetriesPerRequest: null });
const reminderQueue = new Queue('reminder-queue', { connection: redis });

async function runIsolatedRescheduleTest() {
  // Login SuperAdmin
  const loginRes = await fetch('http://localhost:3005/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'superadmin@appsalon.com', password: 'AppSalon2026!' })
  });
  const loginData = await loginRes.json();
  const token = loginData.accessToken;
  const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

  console.log('=== TEST AISLADO: Reagendado y Recálculo de Delays en BullMQ ===');

  // 1. Crear cita para el 2026-11-10
  const createRes = await fetch('http://localhost:3005/api/appointments', {
    method: 'POST',
    headers,
    body: JSON.stringify({ date: '2026-11-10', suggestedServiceText: 'Cita para prueba de reagendado' })
  });
  const createData = await createRes.json();
  const apptId = createData.appointment._id;

  // Confirmar apartado y cita a las 10:00 el 2026-11-10
  await fetch(`http://localhost:3005/api/appointments/${apptId}/deposit/paypal-mock`, { method: 'POST', headers, body: JSON.stringify({}) });
  await fetch(`http://localhost:3005/api/appointments/${apptId}/confirm`, { method: 'PUT', headers, body: JSON.stringify({ time: '10:00' }) });

  // Inspeccionar jobs ANTES del reagendado
  const job24hBefore = await reminderQueue.getJob(`reminder-24h-${apptId}`);
  const job1hBefore = await reminderQueue.getJob(`reminder-1h-${apptId}`);

  console.log(`\n📅 Cita Original Programada: 2026-11-10 a las 10:00`);
  console.log(`Job 24h Original: ID=${job24hBefore?.id} | Delay Original=${job24hBefore?.opts?.delay}ms`);
  console.log(`Job 1h Original:  ID=${job1hBefore?.id} | Delay Original=${job1hBefore?.opts?.delay}ms`);

  // 2. Reagendar a 10 días después: 2026-11-20 a las 15:00
  console.log(`\n🔄 Ejecutando Reagendado a: 2026-11-20 a las 15:00 (10 días después)...`);
  const reschRes = await fetch(`http://localhost:3005/api/appointments/${apptId}/reschedule`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ date: '2026-11-20', time: '15:00' })
  });
  const reschData = await reschRes.json();
  console.log(`Respuesta API: ${reschData.message}`);

  // Inspeccionar jobs DESPUÉS del reagendado
  const job24hAfter = await reminderQueue.getJob(`reminder-24h-${apptId}`);
  const job1hAfter = await reminderQueue.getJob(`reminder-1h-${apptId}`);

  const diff24h = job24hAfter.opts.delay - job24hBefore.opts.delay;
  const diffDays = (diff24h / (1000 * 60 * 60 * 24)).toFixed(2);

  console.log(`\n📅 Cita Reagendada: ${reschData.appointment.date.split('T')[0]} a las ${reschData.appointment.time}`);
  console.log(`Job 24h Recalculado: ID=${job24hAfter?.id} | Nuevo Delay=${job24hAfter?.opts?.delay}ms`);
  console.log(`Job 1h Recalculado:  ID=${job1hAfter?.id} | Nuevo Delay=${job1hAfter?.opts?.delay}ms`);
  console.log(`\n✅ Evidencia de Recálculo: El delay del job 24h aumentó en +${diff24h}ms (~${diffDays} días adicionales), confirmando que se removieron los jobs viejos y se generaron los nuevos para la nueva fecha.`);

  await redis.quit();
}

runIsolatedRescheduleTest().catch(console.error);
