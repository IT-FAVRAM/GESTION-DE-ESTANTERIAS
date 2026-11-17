// Configura device_1781849033389_xdfu4l como kiosko de PRENSAS-MECANIZADO.
// Prensas y Mecanizado comparten la estantería PRE (vista combinada).
//
// Uso: node configure_prensas_mecanizado_device.js          (dry-run)
//      node configure_prensas_mecanizado_device.js --apply  (ejecuta)
const admin = require('../../../servidor/node_modules/firebase-admin');
const serviceAccount = require('../../../serviceAccount.json');

admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });

const db = admin.firestore();
const DEVICE_ID = 'device_1781849033389_xdfu4l';
const APPLY = process.argv.includes('--apply');

const updates = {
  name: 'Kiosko Prensas-Mecanizado',
  type: 'KIOSK',
  assignedShelf: 'PRE',
  allowedShelves: ['PRE'],
  kioskId: 'kiosko-mecanizado',
  active: true,
  updatedAt: new Date().toISOString(),
};

async function run() {
  const ref = db.collection('dispositivos').doc(DEVICE_ID);
  const snap = await ref.get();

  if (!snap.exists) {
    console.error(`❌ Dispositivo no encontrado: ${DEVICE_ID}`);
    process.exit(1);
  }

  const d = snap.data();
  console.log(`Antes: ${JSON.stringify({ name: d.name, assignedShelf: d.assignedShelf, allowedShelves: d.allowedShelves, kioskId: d.kioskId })}`);
  console.log(`Después: ${JSON.stringify(updates)}`);

  if (!APPLY) {
    console.log('🔍 DRY-RUN — no se ha escrito nada. Ejecuta con --apply para aplicar.');
    process.exit(0);
  }

  await ref.set(updates, { merge: true });
  console.log('✅ Aplicado.');
  process.exit(0);
}

run().catch((e) => { console.error('❌ Error:', e); process.exit(1); });
