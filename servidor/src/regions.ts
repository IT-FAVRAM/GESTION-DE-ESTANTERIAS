import * as functions from 'firebase-functions';

/**
 * Regiones de las funciones invocables desde la app (onCall).
 *
 * Firestore está en Europa (eur3). Antes las funciones solo vivían en
 * us-central1: cada operación cruzaba el Atlántico al llamar a la función y otra
 * vez en cada lectura o escritura de su transacción.
 *
 * Se despliegan en las DOS regiones mientras dure el cambio: la app nueva llama a
 * europe-west1 y los kioskos que aún tengan la versión anterior siguen usando
 * us-central1. Cuando todos los kioskos hayan cargado la versión nueva, se puede
 * quitar 'us-central1' de esta lista (ver documentacion/RENDIMIENTO-Y-SEGURIDAD.md).
 *
 * Solo para onCall: los disparadores de Firestore y las tareas programadas NO van
 * aquí, porque en dos regiones se ejecutarían dos veces.
 */
export const CALLABLE_REGIONS = ['us-central1', 'europe-west1'] as const;

/** Región a la que llama la app nueva (debe coincidir con lib/firebase del cliente). */
export const APP_REGION = 'europe-west1';

export const callable = functions.region(...CALLABLE_REGIONS);
