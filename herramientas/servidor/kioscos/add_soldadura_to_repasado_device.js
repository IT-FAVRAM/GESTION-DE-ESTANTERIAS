// Añade las estanterías de SOLDADURA (SOL, SXP, CS, RSO) a allowedShelves
// del kiosko de REPASADO device_1781612490504_ral0ku.
//
// Uso: node add_soldadura_to_repasado_device.js          (dry-run)
//      node add_soldadura_to_repasado_device.js --apply  (ejecuta)
const admin = require('../../../servidor/node_modules/firebase-admin');
const serviceAccount = require('../../../serviceAccount.json');

admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });

const db = admin.firestore();
const DEVICE_ID = 'device_1781612490504_ral0ku';
const SHELVES = ['SOL', 'SXP', 'CS', 'RSO'];
const APPLY = process.argv.includes('--apply');

async function run() {
  const ref = db.collection('dispositivos').doc(DEVICE_ID);
  const snap = await ref.get();

  if (!snap.exists) {
    console.error(`❌ Dispositivo no encontrado: ${DEVICE_ID}`);
    process.exit(1);
  }

  const d = snap.data();
  const current = Array.isArray(d.allowedShelves) && d.allowedShelves.length ? d.allowedShelves : ['REP'];
  const missing = SHELVES.filter((s) => !current.includes(s));

  if (missing.length === 0) {
    console.log(`${DEVICE_ID} (${d.name}): ya tiene todas las estanterías de soldadura`);
    process.exit(0);
  }

  const next = [...current, ...missing];
  console.log(`${DEVICE_ID} (${d.name}): ${JSON.stringify(current)} → ${JSON.stringify(next)}`);

  if (!APPLY) {
    console.log('🔍 DRY-RUN — no se ha escrito nada. Ejecuta con --apply para aplicar.');
    process.exit(0);
  }

  await ref.update({ allowedShelves: next, updatedAt: new Date().toISOString() });
  console.log('✅ Aplicado.');
  process.exit(0);
}

run().catch((e) => { console.error('❌ Error:', e); process.exit(1); });
