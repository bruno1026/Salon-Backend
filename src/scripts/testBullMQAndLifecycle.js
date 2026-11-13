const mongoose = require('mongoose');
const { Queue } = require('bullmq');
const Redis = require('ioredis');

const redis = new Redis({ host: 'localhost', port: 6379, maxRetriesPerRequest: null });
const depositTimeoutQueue = new Queue('deposit-timeout-queue', { connection: redis });
const reminderQueue = new Queue('reminder-queue', { connection: redis });

async function runTests() {
  // Login SuperAdmin
  const loginRes = await fetch('http://localhost:3005/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'superadmin@appsalon.com', password: 'AppSalon2026!' })
  });
  const loginData = await loginRes.json();
  const token = loginData.accessToken;
  const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

  await mongoose.connect('mongodb+srv://root:z8sAJup3LxmSJEdR@appsalon2.kesc67i.mongodb.net/appsalon_dev?retryWrites=true&w=majority');
  const AppointmentModel = mongoose.model('Appointment', new mongoose.Schema({}, { strict: false }));

  console.log('=== TEST 1: Ventana 1 - Expiración de Apartado (15 min) ===');
  const create1Res = await fetch('http://localhost:3005/api/appointments', {
    method: 'POST',
    headers,
    body: JSON.stringify({ date: '2026-11-15', suggestedServiceText: 'Cita para expirar' })
  });
  const create1Data = await create1Res.json();
  const appt1Id = create1Data.appointment._id;
  console.log(`Cita Creada ID: ${appt1Id} | Status Inicial: ${create1Data.appointment.status}`);

  // Acelerar job a 100ms para probar el worker
  await depositTimeoutQueue.add('deposit-timeout-job', { appointmentId: appt1Id }, { delay: 100 });
  await new Promise((r) => setTimeout(r, 1500)); // Esperar 1.5s a que el worker procese

  const expAppt = await AppointmentModel.findById(appt1Id);
  console.log(`Status de Cita tras expiración de Ventana 1: [ ${expAppt.status} ] (Esperado: cancelled_admin)\n`);

  console.log('=== TEST 2: Remoción de Job depositTimeout al Confirmar Cita ===');
  const create2Res = await fetch('http://localhost:3005/api/appointments', {
    method: 'POST',
    headers,
    body: JSON.stringify({ date: '2026-11-20', suggestedServiceText: 'Cita para confirmar' })
  });
  const create2Data = await create2Res.json();
  const appt2Id = create2Data.appointment._id;

  const jobBeforeConfirm = await depositTimeoutQueue.getJob(`deposit-timeout-${appt2Id}`);
  console.log(`Estado del job depositTimeout ANTES de confirmar: ${jobBeforeConfirm ? 'ENCOLADO (' + jobBeforeConfirm.id + ')' : 'null'}`);

  // Confirmar apartado y cita
  await fetch(`http://localhost:3005/api/appointments/${appt2Id}/deposit/paypal-mock`, { method: 'POST', headers, body: JSON.stringify({}) });
  await fetch(`http://localhost:3005/api/appointments/${appt2Id}/confirm`, { method: 'PUT', headers, body: JSON.stringify({ time: '11:00' }) });

  const jobAfterConfirm = await depositTimeoutQueue.getJob(`deposit-timeout-${appt2Id}`);
  console.log(`Estado del job depositTimeout DESPUÉS de confirmar: [ ${jobAfterConfirm} ] (Esperado: null -> Removido explícitamente)\n`);

  console.log('=== TEST 3: Inspección de reminderQueue (Jobs 24h y 1h encolados) ===');
  const job24h = await reminderQueue.getJob(`reminder-24h-${appt2Id}`);
  const job1h = await reminderQueue.getJob(`reminder-1h-${appt2Id}`);

  console.log(`Job 24h encolado: ID=${job24h?.id} | Name=${job24h?.name} | Delay=${job24h?.opts?.delay}ms`);
  console.log(`Job 1h encolado: ID=${job1h?.id} | Name=${job1h?.name} | Delay=${job1h?.opts?.delay}ms\n`);

  console.log('=== TEST 4: Reagendado (PUT /reschedule) y Cancelación (DELETE /:id) con Limpieza de Jobs ===');
  // Reagendar
  const reschRes = await fetch(`http://localhost:3005/api/appointments/${appt2Id}/reschedule`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ date: '2026-11-21', time: '12:00' })
  });
  const reschData = await reschRes.json();
  console.log('Reagendado exitoso:', reschData.message, 'Nueva fecha:', reschData.appointment.date.split('T')[0]);

  // Cancelar (DELETE /:id)
  const cancelRes = await fetch(`http://localhost:3005/api/appointments/${appt2Id}`, {
    method: 'DELETE',
    headers,
    body: JSON.stringify({ reason: 'Prueba de cancelación y limpieza' })
  });
  const cancelData = await cancelRes.json();
  console.log('Cancelación exitosa:', cancelData.message, 'Status:', cancelData.appointment.status);

  // Verificar que los jobs de recordatorio fueron removidos de BullMQ
  const job24hAfterCancel = await reminderQueue.getJob(`reminder-24h-${appt2Id}`);
  const job1hAfterCancel = await reminderQueue.getJob(`reminder-1h-${appt2Id}`);
  console.log(`Job 24h tras cancelación: [ ${job24hAfterCancel} ] (Esperado: null)`);
  console.log(`Job 1h tras cancelación: [ ${job1hAfterCancel} ] (Esperado: null)\n`);

  await redis.quit();
  await mongoose.disconnect();
}

runTests().catch(console.error);
