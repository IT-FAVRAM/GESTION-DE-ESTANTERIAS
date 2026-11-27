// Añade el carro Amada (CAM) a allowedShelves de los kioskos de PLEGADORA.
// El servidor ya autoriza CAM a los kioskos PLE (authz.ts); solo falta mostrarlo.
//
// Uso: node add_amada_to_plegadora_devices.js          (dry-run)
//      node add_amada_to_plegadora_devices.js --apply  (ejecuta)
const admin = require('../../../servidor/node_modules/firebase-admin');
const serviceAccount = require('../../../serviceAccount.json');

admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });

const db = admin.firestore();
const DEVICE_IDS = [
  'device_1783320319826_vt0sal', // Ordenador plegadora (AMADA)
  'device_1781522157962_dq474z', // Ordenador plegadora 2
  'device_1781787230852_y56p4q', // Tablet plegadora
];
const SHELF = 'CAM';
const APPLY = process.argv.includes('--apply');

async function run() {
  for (const id of DEVICE_IDS) {
    const ref = db.collection('dispositivos').doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      console.error(`${id}: no encontrado, se omite`);
      continue;
    }

    const d = snap.data();
    const assigned = String(d.assignedShelf || '').toUpperCase();
    const current = Array.isArray(d.allowedShelves) ? d.allowedShelves : [];
    const label = `${id} (${d.name}, assignedShelf=${assigned || '-'}, kioskId=${d.kioskId || '-'}, visualOnly=${!!d.visualOnly})`;

    if (assigned !== 'PLE') {
      console.log(`${label}: no es kiosko de plegadora, se omite`);
      continue;
    }
    // Al pulsar una estantería, el kiosko solo deja entrar si está en kiosks.shelves.
    if (d.kioskId) {
      const kref = db.collection('kiosks').doc(d.kioskId);
      const ksnap = await kref.get();
      const kshelves = ksnap.exists && Array.isArray(ksnap.data().shelves) ? ksnap.data().shelves : null;
      if (kshelves && !kshelves.includes(SHELF)) {
        console.log(`  kiosks/${d.kioskId}.shelves: ${JSON.stringify(kshelves)} -> ${JSON.stringify([...kshelves, SHELF])}`);
        if (APPLY) await kref.update({ shelves: [...kshelves, SHELF], updatedAt: new Date().toISOString() });
      }
    }
    if (current.includes(SHELF)) {
      console.log(`${label}: ya tiene ${SHELF} ${JSON.stringify(current)}`);
      continue;
    }

    // Sin allowedShelves el kiosko muestra las de su documento en 'kiosks': se parte de ellas.
    let base = current;
    if (!base.length && d.kioskId) {
      const kiosk = await db.collection('kiosks').doc(d.kioskId).get();
      base = kiosk.exists && Array.isArray(kiosk.data().shelves) ? kiosk.data().shelves : [];
    }
    if (!base.length) base = [assigned];
    const next = [...base, SHELF];
    console.log(`${label}: ${JSON.stringify(current)} -> ${JSON.stringify(next)}`);
    if (APPLY) {
      await ref.update({ allowedShelves: next, updatedAt: new Date().toISOString() });
      console.log('  aplicado');
    }
  }
  if (!APPLY) console.log('DRY-RUN: no se ha escrito nada. Ejecuta con --apply para aplicar.');
  process.exit(0);
}

run().catch((e) => { console.error('Error:', e.message); process.exit(1); });
