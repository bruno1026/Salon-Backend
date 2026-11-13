const mongoose = require('mongoose');

async function runTest() {
  // 1. SuperAdmin Login
  const loginRes = await fetch('http://localhost:3005/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'superadmin@appsalon.com', password: 'AppSalon2026!' })
  });
  const loginData = await loginRes.json();
  const token = loginData.accessToken;
  const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

  // 2. Fetch catalog service for "Tinte Completo" (90 min)
  await mongoose.connect('mongodb+srv://root:z8sAJup3LxmSJEdR@appsalon2.kesc67i.mongodb.net/appsalon_dev?retryWrites=true&w=majority');
  const ServiceModel = mongoose.model('Service', new mongoose.Schema({ name: String, duration: Number }));
  const tinteService = await ServiceModel.findOne({ name: 'Tinte Completo' });
  const tinteId = tinteService._id.toString();

  console.log('--- TEST 1: Crear Cita 1 ---');
  const appt1Res = await fetch('http://localhost:3005/api/appointments', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      date: '2026-10-10',
      suggestedServiceText: 'Tinte sugerido por cliente',
      guestName: 'Valeria Gomez',
      guestPhone: '+5215577778888'
    })
  });
  const appt1Data = await appt1Res.json();
  console.log('Respuesta Cita 1:', JSON.stringify(appt1Data));
  const appt1Id = appt1Data.appointment._id;

  console.log('\n--- TEST 2: Confirmar Apartado PayPal Mock ---');
  const payRes = await fetch(`http://localhost:3005/api/appointments/${appt1Id}/deposit/paypal-mock`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ transactionId: 'paypal_mock_12345' })
  });
  const payData = await payRes.json();
  console.log('Apartado PayPal:', payData.message, 'Confirmed:', payData.appointment.depositConfirmed);

  console.log('\n--- TEST 3: Confirmar Cita 1 a las 14:00 (90 min tinte -> ocupa 14:00 a 15:30) ---');
  const conf1Res = await fetch(`http://localhost:3005/api/appointments/${appt1Id}/confirm`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ time: '14:00', services: [tinteId] })
  });
  const conf1Data = await conf1Res.json();
  console.log('Cita 1 Confirmada:', conf1Data.message, 'Hora:', conf1Data.appointment.time, 'Duración:', conf1Data.appointment.totalDuration, 'min');

  console.log('\n--- TEST 4: Crear Cita 2 ---');
  const appt2Res = await fetch('http://localhost:3005/api/appointments', {
    method: 'POST',
    headers,
    body: JSON.stringify({ date: '2026-10-10', suggestedServiceText: 'Manicura libre' })
  });
  const appt2Data = await appt2Res.json();
  const appt2Id = appt2Data.appointment._id;

  await fetch(`http://localhost:3005/api/appointments/${appt2Id}/deposit/paypal-mock`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ transactionId: 'paypal_mock_67890' })
  });

  console.log('\n--- TEST 5: Intento de Confirmar Cita 2 a las 14:30 (TRASLAPE PARCIAL CON 14:00-15:30) ---');
  const conf2OverlapRes = await fetch(`http://localhost:3005/api/appointments/${appt2Id}/confirm`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ time: '14:30' })
  });
  const conf2OverlapData = await conf2OverlapRes.json();
  console.log('HTTP Status Traslape:', conf2OverlapRes.status);
  console.log('Respuesta Rechazo Traslape:', JSON.stringify(conf2OverlapData));

  console.log('\n--- TEST 6: Confirmar Cita 2 en Horario Válido (16:00) ---');
  const conf2OkRes = await fetch(`http://localhost:3005/api/appointments/${appt2Id}/confirm`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ time: '16:00' })
  });
  const conf2OkData = await conf2OkRes.json();
  console.log('Cita 2 Confirmada a las 16:00:', conf2OkData.message);

  console.log('\n--- TEST 7: Marcar No-Show en Cita 2 ---');
  const noShowRes = await fetch(`http://localhost:3005/api/appointments/${appt2Id}/no-show`, {
    method: 'POST',
    headers
  });
  const noShowData = await noShowRes.json();
  console.log('No-Show Cita 2:', noShowData.message, 'Nuevo Status:', noShowData.appointment.status);

  await mongoose.disconnect();
}

runTest().catch(console.error);
