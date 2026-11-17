/**
 * Pruebas de seguridad de dispositivos (kioskos) y sesiones anónimas.
 * Ejecutar: npm run build && node --test tests/device_security.test.cjs
 * Usan un firebase-admin falso en memoria: sin red, sin emuladores, sin credenciales.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');
const fake = require('./helpers/fakeFirebaseAdmin.cjs');

const originalLoad = Module._load;
Module._load = function load(request, ...rest) {
  if (request === 'firebase-admin') return fake;
  return originalLoad.call(this, request, ...rest);
};
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'demo-test';

const { resolveDeviceConfig, adminOperate } = require('../lib/src/admin.js');
const { resolveOperationalActor } = require('../lib/src/authz.js');

const anon = (uid, extra = {}) => ({ auth: { uid, token: { firebase: { sign_in_provider: 'anonymous' }, ...extra } } });
const superadmin = { auth: { uid: 'sa', token: { role: 'SUPERADMIN', firebase: { sign_in_provider: 'password' } } } };
const devices = () => fake.__state.table('dispositivos');
const addDevice = (id, data = {}) => devices().set(id, { type: 'KIOSK', active: true, assignedShelf: 'PRE', ...data });
const session = (deviceId, role = 'OPERARIO') => ({ role, deviceId, operarioId: '123' });
const denied = { code: 'permission-denied' };

test.beforeEach(() => fake.__state.reset());

test('CALIDAD anónima se rechaza siempre (crítico 1)', async () => {
  addDevice('dev-cal', { assignedShelf: 'CAL' });
  await assert.rejects(resolveOperationalActor(anon('u1'), session('', 'CALIDAD')), denied);
  await assert.rejects(resolveOperationalActor(anon('u1', { deviceId: 'dev-cal' }), session('dev-cal', 'CALIDAD')), denied);
});

test('ADMIN anónimo se rechaza', async () => {
  addDevice('dev-1');
  await assert.rejects(resolveOperationalActor(anon('u1'), session('dev-1', 'ADMIN')), denied);
});

test('dispositivo sin clave: por ID se vincula y recibe claims con deviceId', async () => {
  addDevice('dev-1');
  const res = await resolveDeviceConfig.run({ deviceId: 'dev-1' }, anon('u1'));
  assert.equal(res.exists, true);
  assert.equal(res.deviceId, 'dev-1');
  assert.deepEqual(fake.__state.claims.get('u1'), { validatedDevice: true, deviceId: 'dev-1' });
  assert.deepEqual(devices().get('dev-1').boundUids, ['u1']);
});

test('token de otro dispositivo no puede operar este (crítico 2)', async () => {
  addDevice('dev-1');
  await assert.rejects(resolveOperationalActor(anon('u1', { deviceId: 'dev-otro' }), session('dev-1')), denied);
});

test('token antiguo sin deviceId sigue valiendo en dispositivo sin clave (compatibilidad)', async () => {
  addDevice('dev-1');
  const actor = await resolveOperationalActor(anon('u1', { validatedDevice: true }), session('dev-1'));
  assert.equal(actor.deviceId, 'dev-1');
});

test('kiosko con clave: el ID público solo ya no vale (crítico 2)', async () => {
  addDevice('dev-pre');
  const { kioskKey } = await adminOperate.run({ op: 'generateKioskKey', payload: { deviceId: 'dev-pre' } }, superadmin);
  assert.match(kioskKey, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(devices().get('dev-pre').kioskKeyHash, kioskKey);

  const byId = await resolveDeviceConfig.run({ deviceId: 'dev-pre' }, anon('atacante'));
  assert.deepEqual(byId, { exists: false, claimsUpdated: false });
  assert.equal(fake.__state.claims.has('atacante'), false);
  await assert.rejects(resolveOperationalActor(anon('atacante', { validatedDevice: true }), session('dev-pre')), denied);

  const wrongKey = await resolveDeviceConfig.run({ deviceId: 'x', kioskKey: 'A'.repeat(43) }, anon('atacante'));
  assert.equal(wrongKey.exists, false);
});

test('kiosko con clave: con la clave se identifica, recibe su ID real y puede operar', async () => {
  addDevice('dev-pre');
  const { kioskKey } = await adminOperate.run({ op: 'generateKioskKey', payload: { deviceId: 'dev-pre' } }, superadmin);
  const res = await resolveDeviceConfig.run({ deviceId: 'device_nuevo_aleatorio', kioskKey }, anon('kiosko'));
  assert.equal(res.exists, true);
  assert.equal(res.deviceId, 'dev-pre');
  const token = { validatedDevice: true, deviceId: 'dev-pre' };
  const actor = await resolveOperationalActor(anon('kiosko', token), session('dev-pre'));
  assert.equal(actor.assignedShelf, 'PRE');
  const again = await resolveDeviceConfig.run({ deviceId: 'dev-pre' }, anon('kiosko', token));
  assert.equal(again.exists, true, 'la sesión ya vinculada sigue valiendo sin la clave (recargas)');
});

test('clave nueva: anula la anterior y revoca las sesiones vinculadas', async () => {
  addDevice('dev-pre');
  const first = await adminOperate.run({ op: 'generateKioskKey', payload: { deviceId: 'dev-pre' } }, superadmin);
  await resolveDeviceConfig.run({ deviceId: 'x', kioskKey: first.kioskKey }, anon('kiosko'));
  await adminOperate.run({ op: 'generateKioskKey', payload: { deviceId: 'dev-pre' } }, superadmin);
  assert.equal(fake.__state.claims.get('kiosko'), null);
  assert.equal(fake.__state.revoked.has('kiosko'), true);
  const old = await resolveDeviceConfig.run({ deviceId: 'x', kioskKey: first.kioskKey }, anon('kiosko2'));
  assert.equal(old.exists, false);
});

test('sin clave: se apuntan 5 sesiones pero no se revoca a nadie (no se puede echar al kiosko)', async () => {
  addDevice('dev-1');
  for (let i = 1; i <= 6; i += 1) await resolveDeviceConfig.run({ deviceId: 'dev-1' }, anon(`u${i}`));
  assert.deepEqual(devices().get('dev-1').boundUids, ['u2', 'u3', 'u4', 'u5', 'u6']);
  assert.equal(fake.__state.revoked.size, 0);
});

test('con clave: se guardan 5 sesiones y las que salen se revocan', async () => {
  addDevice('dev-pre');
  const { kioskKey } = await adminOperate.run({ op: 'generateKioskKey', payload: { deviceId: 'dev-pre' } }, superadmin);
  for (let i = 1; i <= 6; i += 1) await resolveDeviceConfig.run({ deviceId: 'x', kioskKey }, anon(`k${i}`));
  assert.deepEqual(devices().get('dev-pre').boundUids, ['k2', 'k3', 'k4', 'k5', 'k6']);
  assert.equal(fake.__state.revoked.has('k1'), true);
  assert.equal(fake.__state.claims.get('k1'), null);
});

test('poner clave revoca también las sesiones apuntadas cuando no tenía', async () => {
  addDevice('dev-pre');
  await resolveDeviceConfig.run({ deviceId: 'dev-pre' }, anon('suplantador'));
  await adminOperate.run({ op: 'generateKioskKey', payload: { deviceId: 'dev-pre' } }, superadmin);
  assert.equal(fake.__state.revoked.has('suplantador'), true);
  assert.equal(fake.__state.claims.get('suplantador'), null);
});

test('quitar clave: el kiosko vuelve a entrar solo con su ID, como antes', async () => {
  addDevice('dev-pre');
  const { kioskKey } = await adminOperate.run({ op: 'generateKioskKey', payload: { deviceId: 'dev-pre' } }, superadmin);
  await adminOperate.run({ op: 'removeKioskKey', payload: { deviceId: 'dev-pre' } }, superadmin);
  assert.equal(devices().get('dev-pre').kioskKeyHash, null);
  const byId = await resolveDeviceConfig.run({ deviceId: 'dev-pre' }, anon('kiosko'));
  assert.equal(byId.exists, true);
  const oldKey = await resolveDeviceConfig.run({ deviceId: 'x', kioskKey }, anon('otro'));
  assert.equal(oldKey.exists, false, 'la clave anulada ya no identifica');
});

test('un ID con «/» no llega a otra ruta de Firestore', async () => {
  addDevice('dev-1');
  await assert.rejects(adminOperate.run({ op: 'removeKioskKey', payload: { deviceId: 'dev-1/x/y' } }, superadmin), /no encontrado/i);
  const res = await resolveDeviceConfig.run({ deviceId: 'dev-1/x/y' }, anon('u1'));
  assert.equal(res.exists, false);
});

test('generateKioskKey, removeKioskKey y unbindDevice solo para SUPERADMIN', async () => {
  addDevice('dev-1');
  const admin = { auth: { uid: 'a', token: { role: 'ADMIN' } } };
  await assert.rejects(adminOperate.run({ op: 'generateKioskKey', payload: { deviceId: 'dev-1' } }, admin), denied);
  await assert.rejects(adminOperate.run({ op: 'removeKioskKey', payload: { deviceId: 'dev-1' } }, admin), denied);
  await assert.rejects(adminOperate.run({ op: 'unbindDevice', payload: { deviceId: 'dev-1' } }, anon('u1')), denied);
});

test('sesión con email: la clave se ignora y no se tocan claims', async () => {
  addDevice('dev-1');
  const email = { auth: { uid: 'jefe', token: { firebase: { sign_in_provider: 'password' } } } };
  const res = await resolveDeviceConfig.run({ deviceId: 'dev-1', kioskKey: 'A'.repeat(43) }, email);
  assert.equal(res.exists, true);
  assert.equal(fake.__state.claims.has('jefe'), false);
});
