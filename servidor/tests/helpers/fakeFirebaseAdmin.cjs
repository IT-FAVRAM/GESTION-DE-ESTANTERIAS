/**
 * Doble en memoria de firebase-admin para probar funciones sin red ni credenciales.
 * Cubre solo lo que usan resolveDeviceConfig, adminOperate y resolveOperationalActor.
 * `apps` no está vacío para que firebaseAdmin.ts no intente inicializar ni leer claves.
 */
const collections = new Map();
const claims = new Map();
const revoked = new Set();

const table = (name) => {
  if (!collections.has(name)) collections.set(name, new Map());
  return collections.get(name);
};

const makeRef = (name, id) => ({
  id,
  async get() {
    const data = table(name).get(id);
    return {
      id, ref: makeRef(name, id), exists: data !== undefined,
      data: () => (data ? { ...data } : undefined),
      get: (field) => (data ? data[field] : undefined),
    };
  },
  async set(data, opts) {
    const prev = opts?.merge ? table(name).get(id) || {} : {};
    table(name).set(id, { ...prev, ...data });
  },
  async update(data) {
    if (!table(name).has(id)) throw new Error('NOT_FOUND');
    table(name).set(id, { ...table(name).get(id), ...data });
  },
});

const makeCollection = (name) => ({
  doc: (id) => makeRef(name, id),
  where: (field, _op, value) => ({
    limit: () => ({
      async get() {
        const docs = [];
        for (const [id] of table(name)) {
          const snap = await makeRef(name, id).get();
          if (snap.get(field) === value) docs.push(snap);
        }
        return { empty: docs.length === 0, docs };
      },
    }),
  }),
});

const firestore = () => ({
  collection: makeCollection,
  runTransaction: async (fn) => fn({ get: (ref) => ref.get(), update: (ref, d) => ref.update(d) }),
});

const auth = () => ({
  setCustomUserClaims: async (uid, value) => { claims.set(uid, value); },
  revokeRefreshTokens: async (uid) => { revoked.add(uid); },
});

module.exports = {
  apps: [{}], initializeApp() {}, credential: {}, firestore, auth,
  __state: { table, claims, revoked, reset() { collections.clear(); claims.clear(); revoked.clear(); } },
};
