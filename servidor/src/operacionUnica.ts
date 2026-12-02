import * as functions from 'firebase-functions';
import { admin } from './firebaseAdmin';

const OP_ID_VALIDO = /^[A-Za-z0-9_-]{8,64}$/;
const VIDA_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Hace que una operacion con el mismo opId se ejecute UNA sola vez.
 * Si la red se corta justo despues de escribir y el cliente repite, devuelve el
 * resultado de la primera vez en vez de ubicar otra pieza.
 * Sin opId (clientes antiguos) no hace nada especial.
 * Las marcas viven en `_ops` (cerrada a clientes). `expireAt` permite una politica TTL en Firestore.
 */
export const unaSolaVez = async <T extends object>(
  data: any,
  context: any,
  ejecutar: () => Promise<T>,
  db: FirebaseFirestore.Firestore = admin.firestore(),
): Promise<T | (T & { repetida: true })> => {
  const opId = String(data?.opId ?? '');
  if (!OP_ID_VALIDO.test(opId)) return ejecutar();

  const quien = String(context?.auth?.uid ?? 'dispositivo');
  const marca = db.collection('_ops').doc(`${quien}_${opId}`);
  try {
    await marca.create({ estado: 'en curso', op: String(data?.op ?? ''), creada: new Date().toISOString(), expireAt: new Date(Date.now() + VIDA_MS) });
  } catch (e: any) {
    if (e?.code !== 6 && e?.code !== 'already-exists') throw e;
    const previa = (await marca.get()).data();
    if (previa?.estado === 'hecha') return { ...(previa.resultado ?? { ok: true }), repetida: true } as T & { repetida: true };
    throw new functions.https.HttpsError('aborted', 'Esa operacion ya se esta procesando. Espera un momento.');
  }

  try {
    const resultado = await ejecutar();
    await marca.update({ estado: 'hecha', resultado: JSON.parse(JSON.stringify(resultado)) });
    return resultado;
  } catch (error) {
    await marca.delete().catch(() => undefined);
    throw error;
  }
};
