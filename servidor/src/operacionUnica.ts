import { createHash } from 'node:crypto';
import * as functions from 'firebase-functions';
import { admin } from './firebaseAdmin';

const OP_ID_VALIDO = /^[A-Za-z0-9_-]{8,64}$/;
const VIDA_MS = 7 * 24 * 60 * 60 * 1000;

const huellaDe = (data: any): string =>
  createHash('sha256').update(JSON.stringify({ op: data?.op ?? '', payload: data?.payload ?? {} })).digest('hex');

/**
 * Hace que una operacion con el mismo opId se ejecute UNA sola vez.
 * Si la red se corta justo despues de escribir y el cliente repite, devuelve el resultado
 * de la primera vez en vez de ubicar otra pieza.
 * - `quien` es la identidad YA validada del que opera (el opId de uno no vale para otro).
 * - Sin opId valido (clientes antiguos) no hace nada especial.
 * - El mismo opId con otra operacion o distintos datos se rechaza.
 * - Si la marca queda "en curso" (la funcion murio a medias) no se sabe si se hizo: se rechaza y
 *   el cliente debe mirar donde esta la pieza antes de repetir. Nunca se reejecuta a ciegas.
 * Las marcas viven en `_ops` (cerrada a clientes). `expireAt` permite una politica TTL en Firestore.
 */
export const unaSolaVez = async <T extends object>(
  data: any,
  quien: string,
  ejecutar: () => Promise<T>,
  db: FirebaseFirestore.Firestore = admin.firestore(),
): Promise<T | (T & { repetida: true })> => {
  const opId = String(data?.opId ?? '');
  if (!OP_ID_VALIDO.test(opId)) return ejecutar();

  const huella = huellaDe(data);
  const marca = db.collection('_ops').doc(`${quien}_${opId}`);
  try {
    await marca.create({ estado: 'en curso', op: String(data?.op ?? ''), huella, creada: new Date().toISOString(), expireAt: new Date(Date.now() + VIDA_MS) });
  } catch (e: any) {
    if (e?.code !== 6 && e?.code !== 'already-exists') throw e;
    const previa = (await marca.get()).data();
    if (previa?.huella !== huella) {
      throw new functions.https.HttpsError('invalid-argument', 'Ese identificador de operacion ya se uso para otra operacion.');
    }
    if (previa?.estado === 'hecha') return { ...(previa.resultado ?? { ok: true }), repetida: true } as T & { repetida: true };
    throw new functions.https.HttpsError('aborted', 'Esa operacion ya se esta procesando o quedo a medias. Mira donde esta la pieza antes de repetir.');
  }

  let resultado: T;
  try {
    resultado = await ejecutar();
  } catch (error) {
    await marca.delete().catch(() => undefined); // no se hizo nada: se puede repetir
    throw error;
  }
  // Ya esta hecho: si no se puede anotar, NO se borra la marca (borrarla permitiria duplicar al repetir).
  await marca.update({ estado: 'hecha', resultado: JSON.parse(JSON.stringify(resultado)) })
    .catch((e) => console.error('[unaSolaVez] no se pudo anotar el resultado', opId, e?.message));
  return resultado;
};
