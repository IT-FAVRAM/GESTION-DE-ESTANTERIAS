const test = require('node:test');
const assert = require('node:assert');
const { unaSolaVez: ejecutarUnaVez } = require('../lib/src/operacionUnica');

// Firestore falso: solo lo que usa unaSolaVez (create / get / update / delete sobre _ops).
const docs = new Map();
let fallaUpdate = false;
const dbFalsa = ({
  collection: () => ({
    doc: (id) => ({
      create: async (d) => {
        if (docs.has(id)) { const e = new Error('existe'); e.code = 6; throw e; }
        docs.set(id, d);
      },
      get: async () => ({ data: () => docs.get(id) }),
      update: async (d) => { if (fallaUpdate) throw new Error('timeout'); docs.set(id, { ...docs.get(id), ...d }); },
      delete: async () => docs.delete(id),
    }),
  }),
});

const unaSolaVez = (data, quien, hacer) => ejecutarUnaVez(data, quien, hacer, dbFalsa);
const datos = (opId, payload = { articleCode: 'A1' }) => ({ op: 'ubicar', opId, payload });
const reiniciar = () => { docs.clear(); fallaUpdate = false; };

test('la misma operacion repetida se ejecuta una sola vez y devuelve lo mismo', async () => {
  reiniciar();
  let veces = 0;
  const hacer = async () => { veces++; return { ok: true, warning: null }; };
  const a = await unaSolaVez(datos('abcdefgh-0001'), 'u1', hacer);
  const b = await unaSolaVez(datos('abcdefgh-0001'), 'u1', hacer);
  assert.strictEqual(veces, 1);
  assert.strictEqual(a.repetida, undefined);
  assert.strictEqual(b.repetida, true);
  assert.strictEqual(b.ok, true);
});

test('si la operacion falla, se puede repetir', async () => {
  reiniciar();
  let veces = 0;
  await assert.rejects(() => unaSolaVez(datos('abcdefgh-0002'), 'u1', async () => { veces++; throw new Error('boom'); }));
  const r = await unaSolaVez(datos('abcdefgh-0002'), 'u1', async () => { veces++; return { ok: true }; });
  assert.strictEqual(veces, 2);
  assert.strictEqual(r.ok, true);
});

test('si ya se hizo pero no se pudo anotar el resultado, la marca NO se borra y repetir no duplica', async () => {
  reiniciar();
  fallaUpdate = true;
  let veces = 0;
  const hacer = async () => { veces++; return { ok: true }; };
  const a = await unaSolaVez(datos('abcdefgh-0003'), 'u1', hacer);
  assert.strictEqual(a.ok, true);
  await assert.rejects(() => unaSolaVez(datos('abcdefgh-0003'), 'u1', hacer), /a medias/);
  assert.strictEqual(veces, 1);
});

test('una marca antigua "en curso" no se reejecuta a ciegas', async () => {
  reiniciar();
  const huella = require('node:crypto').createHash('sha256')
    .update(JSON.stringify({ op: 'ubicar', payload: { articleCode: 'A1' } })).digest('hex');
  docs.set('u1_abcdefgh-0004', { estado: 'en curso', huella });
  let veces = 0;
  await assert.rejects(() => unaSolaVez(datos('abcdefgh-0004'), 'u1', async () => { veces++; return { ok: true }; }), /procesando|a medias/);
  assert.strictEqual(veces, 0);
});

test('el mismo opId con otra operacion o datos distintos se rechaza', async () => {
  reiniciar();
  await unaSolaVez(datos('abcdefgh-0005'), 'u1', async () => ({ ok: true }));
  await assert.rejects(
    () => unaSolaVez(datos('abcdefgh-0005', { articleCode: 'OTRO' }), 'u1', async () => ({ ok: true })),
    /otra operacion/);
});

test('el opId de un usuario no devuelve el resultado de otro', async () => {
  reiniciar();
  let veces = 0;
  const hacer = async () => { veces++; return { ok: true }; };
  await unaSolaVez(datos('abcdefgh-0006'), 'u1', hacer);
  const b = await unaSolaVez(datos('abcdefgh-0006'), 'u2', hacer);
  assert.strictEqual(veces, 2);
  assert.strictEqual(b.repetida, undefined);
});

test('sin opId valido no hay control (clientes antiguos)', async () => {
  reiniciar();
  let veces = 0;
  const hacer = async () => { veces++; return { ok: true }; };
  await unaSolaVez({ op: 'ubicar' }, 'u1', hacer);
  await unaSolaVez({ op: 'ubicar', opId: 'x' }, 'u1', hacer);
  assert.strictEqual(veces, 2);
  assert.strictEqual(docs.size, 0);
});
