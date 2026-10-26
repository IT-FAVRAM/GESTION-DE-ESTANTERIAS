#!/usr/bin/env node
/**
 * repair_pre_mec_orphans — Mueve a MEC los docs huérfanos de PRE (014-046) y de MEC (001-009).
 *
 * Contexto: PRE y MEC son una sola estantería física con dos colecciones: 001-009 viven en PRE y
 * 014-046 en MEC. Altas antiguas dejaron docs en la colección equivocada (p.ej. shelves/PRE/locations/019),
 * que la pantalla no pinta pero sí cuentan como "para retirar".
 *
 * Por cada huérfano: une sus `items` en el doc correcto (dedup por presenceId), vacía el huérfano y
 * corrige en `items/{presenceId}` el locationIds/shelfCodes. Idempotente.
 *
 * Uso (desde servidor):
 *   npm run build && node lib/scripts/repair_pre_mec_orphans.js          # simulación (no escribe)
 *   npm run build && node lib/scripts/repair_pre_mec_orphans.js --apply  # aplica
 */

import { admin } from '../firebaseAdmin';

const correctShelf = (position: string): 'PRE' | 'MEC' | null => {
  if (!/^\d+$/.test(position)) return null;
  const n = parseInt(position, 10);
  if (n >= 14 && n <= 46) return 'MEC';
  if (n >= 1 && n <= 9) return 'PRE';
  return null;
};

async function repair() {
  const apply = process.argv.includes('--apply');
  const db = admin.firestore();
  console.log(`🔧 Reparar huérfanos PRE/MEC (${apply ? 'APLICAR' : 'SIMULACIÓN'})`);

  let moved = 0;
  for (const wrong of ['PRE', 'MEC'] as const) {
    const snap = await db.collection('shelves').doc(wrong).collection('locations').get();
    for (const doc of snap.docs) {
      const target = correctShelf(doc.id);
      if (!target || target === wrong) continue;
      const items = ((doc.data()?.items || []) as any[]);
      console.log(`- ${wrong}/${doc.id} → ${target}/${doc.id}: ${items.length} artículo(s)`);
      for (const it of items) console.log(`    · ${it.articleCode} ${it.orderFab} (${it.presenceId})`);
      if (items.length === 0 || !apply) continue;

      const destRef = db.collection('shelves').doc(target).collection('locations').doc(doc.id);
      await db.runTransaction(async (tx) => {
        // Firestore exige todas las lecturas antes de escribir.
        const presRefs = items.filter((i) => i?.presenceId).map((i) => db.collection('items').doc(i.presenceId));
        const [destSnap, ...presSnaps] = await Promise.all([tx.get(destRef), ...presRefs.map((r) => tx.get(r))]);
        const destItems = destSnap.exists ? ((destSnap.data()?.items || []) as any[]) : [];
        const have = new Set(destItems.map((i) => i?.presenceId).filter(Boolean));
        const merged = [...destItems, ...items.filter((i) => !i?.presenceId || !have.has(i.presenceId))];
        tx.set(destRef, { position: doc.id, items: merged, isEmpty: merged.length === 0 }, { merge: true });
        tx.set(doc.ref, { position: doc.id, items: [], isEmpty: true }, { merge: true });
        for (const pres of presSnaps) {
          if (!pres.exists) continue;
          tx.update(pres.ref, { locationIds: [`${target}-${doc.id}`], shelfCode: 'PRE', shelfCodes: [target] });
        }
      });
      moved += items.length;
    }
  }
  console.log(apply ? `✅ Movidos ${moved} artículo(s).` : '⚠️ Simulación: nada escrito. Añade --apply.');
}

if (require.main === module) {
  repair().then(() => process.exit(0)).catch((e) => { console.error('❌', e); process.exit(1); });
}
