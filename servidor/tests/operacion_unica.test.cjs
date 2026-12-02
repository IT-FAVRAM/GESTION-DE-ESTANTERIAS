const test = require('node:test');
const assert = require('node:assert');
const { unaSolaVez: ejecutarUnaVez } = require('../lib/operacionUnica');

// Firestore falso: solo lo que usa unaSolaVez (create / get / update / delete sobre _ops).
const docs = new Map();
const dbFalsa = ({
  collection: () => ({
    doc: (id) => ({
      create: async (d) => {
        if (docs.has(id)) { const e = new Error('existe'); e.code = 6; throw e; }
        docs.set(id, d);
      },
      get: async () => ({ data: () => docs.get(id) }),
      update: async (d) => docs.set(id, { ...docs.get(id), ...d }),
      delete: async () => docs.delete(id),
    }),
  }),
});

const unaSolaVez = (data, context, hacer) => ejecutarUnaVez(data, context, hacer, dbFalsa);
const datos = (opId) => ({ op: 'ubicar', opId });
const ctx = { auth: { uid: 'u1' } };

test('la misma operacion repetida se ejecuta una sola vez y devuelve lo mismo', async () => {
  docs.clear();
  let veces = 0;
  const hacer = async () => { veces++; return { ok: true, warning: null }; };
  const a = await unaSolaVez(datos('abcdefgh-0001'), ctx, hacer);
  const b = await unaSolaVez(datos('abcdefgh-0001'), ctx, hacer);
  assert.strictEqual(veces, 1);
  assert.strictEqual(a.repetida, undefined);
  assert.strictEqual(b.repetida, true);
  assert.strictEqual(b.ok, true);
});

test('si la operacion falla, se puede repetir', async () => {
  docs.clear();
  let veces = 0;
  const falla = async () => { veces++; throw new Error('boom'); };
  await assert.rejects(() => unaSolaVez(datos('abcdefgh-0002'), ctx, falla));
  const r = await unaSolaVez(datos('abcdefgh-0002'), ctx, async () => { veces++; return { ok: true }; });
  assert.strictEqual(veces, 2);
  assert.strictEqual(r.ok, true);
});

test('sin opId valido no hay control (clientes antiguos)', async () => {
  docs.clear();
  let veces = 0;
  const hacer = async () => { veces++; return { ok: true }; };
  await unaSolaVez({ op: 'ubicar' }, ctx, hacer);
  await unaSolaVez({ op: 'ubicar', opId: 'x' }, ctx, hacer);
  assert.strictEqual(veces, 2);
  assert.strictEqual(docs.size, 0);
});

test('una operacion todavia en curso no se lanza dos veces', async () => {
  docs.clear();
  docs.set('u1_abcdefgh-0003', { estado: 'en curso' });
  await assert.rejects(() => unaSolaVez(datos('abcdefgh-0003'), ctx, async () => ({ ok: true })), /procesando/);
});
