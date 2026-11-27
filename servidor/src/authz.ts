import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions';
import { isUidBound } from './deviceBinding';

/**
 * La sesión anónima tiene que ser la de ESE dispositivo, no basta con conocer su ID.
 * - Token con claim `deviceId` (lo pone resolveDeviceConfig): debe coincidir.
 * - Kiosko con clave: la sesión debe estar vinculada (se identificó con la clave).
 * Los tokens sin claim `deviceId` (emitidos antes de este cambio) se aceptan solo en
 * dispositivos sin clave, hasta que el kiosko recargue y lo reciba.
 */
const assertSessionOwnsDevice = (
  context: functions.https.CallableContext,
  deviceId: string,
  device: { kioskKeyHash?: string | null; boundUids?: string[] },
): void => {
  const tokenDeviceId = context.auth?.token.deviceId;
  const wrongDevice = typeof tokenDeviceId === 'string' && tokenDeviceId !== deviceId;
  const notBound = Boolean(device.kioskKeyHash) && !isUidBound(device, context.auth?.uid || '');
  if (wrongDevice || notBound) {
    throw new functions.https.HttpsError('permission-denied', 'Esta sesión no pertenece al dispositivo.');
  }
};

const normalize = (value?: string | null) => (value || '').trim().toUpperCase();

/**
 * Estanterías que comparten ubicación física y se operan como una sola vista
 * combinada. PRE (Prensas), MEC (Mecanizado) y PME (código heredado) son la
 * MISMA estantería: el frontend las canonicaliza a 'PRE'. El backend debe
 * replicar esa equivalencia o la retirada/ubicación de un item físico de MEC
 * desde el kiosko de Prensas (o viceversa) se rechaza con permission-denied.
 */
const COMBINED_SHELF_ALIASES: Record<string, string> = { MEC: 'PRE', PME: 'PRE' };

/** Normaliza un código de estantería a su vista combinada canónica. */
const canonicalizeShelf = (code?: string | null) => {
  const c = normalize(code);
  return COMBINED_SHELF_ALIASES[c] ?? c;
};

/** Normaliza valores de sección legacy al nombre unificado */
const normalizeLegacySection = (section: string | null | undefined): string | null => {
  if (!section) return null;
  const normalized = normalize(section);
  if (normalized === 'MECANIZADO' || normalized === 'PRENSAS') {
    return 'PRENSAS_MECANIZADO';
  }
  return normalized;
};

export const normalizeRole = (role?: string | null) => {
  const normalized = normalize(role);
  if (normalized === 'JEFE') {
    return 'JEFE_SECCION';
  }
  return normalized;
};

export type UserContext = {
  uid: string;
  role: string;
  email: string | null;
  section: string | null;
};

export type OperationalActor = UserContext & {
  deviceId?: string | null;
  assignedShelf?: string | null;
  /** Estanterías adicionales que el dispositivo (kiosko) puede operar, además de assignedShelf. */
  allowedShelves?: string[] | null;
  operarioId?: string | null;
  operarioName?: string | null;
};

const WMS_SHELF_SECTION: Record<string, string> = {
  MEC: 'PRENSAS_MECANIZADO',
  PRE: 'PRENSAS_MECANIZADO',
  PME: 'PRENSAS_MECANIZADO',
  PLE: 'PLEGADORA',
  CP1: 'PLEGADORA',
  CP2: 'PLEGADORA',
  SOL: 'SOLDADURA',
  CS: 'SOLDADURA',
  RSO: 'SOLDADURA',
  UTS: 'SOLDADURA',
  SXP: 'SXP',
  REP: 'REPASADO',
  BOM: 'REPASADO',
  PIN: 'PINTURA',
  ZIN: 'ZINCADO',
  CAL: 'CALIDAD',
  COM: 'OTROS',
  RPL: 'AUTOPLEGADORA',
  ARO: 'AUTOPLEGADORA',
  CAM: 'AUTOPLEGADORA',
  CRP: 'AUTOPLEGADORA',
  LASER: 'LASER',
  // Materiales de Mecanizado (pantalla MATERIALES del kiosko).
  MT1: 'PRENSAS_MECANIZADO',
  MT2: 'PRENSAS_MECANIZADO',
};

/**
 * Estanterías de materiales de Mecanizado: las puede operar todo dispositivo
 * con acceso a la estantería combinada PRE/MEC/PME, sin configurarlas una a una.
 */
const MECANIZADO_MATERIAL_SHELVES = new Set(['MT1', 'MT2']);

/**
 * Secciones que pueden tener acceso adicional a otras secciones.
 * Usado para jefes que necesitan acceder a múltiples secciones.
 * Ej: Jefe de PLEGADORA también accede a AUTOPLEGADORA.
 */
const CROSS_SECTION_ACCESS: Record<string, string[]> = {
  // PLEGADORA ↔ AUTOPLEGADORA: acceso bidireccional (secciones contiguas que se
  // operan en conjunto). Cada jefe puede operar estanterías y carros de la otra.
  'PLEGADORA': ['AUTOPLEGADORA'],
  'AUTOPLEGADORA': ['PLEGADORA'],
  // El jefe de SOLDADURA conserva acceso a Soldadura Puntos (SXP), ahora sección
  // propia con jefe dedicado (H / Mario). El jefe de SXP opera solo SXP.
  'SOLDADURA': ['SXP'],
};

/**
 * Estanterías de kiosk que pueden operar en estanterías adicionales.
 * Ej: Kiosk 'PLE' también puede operar en CP1, CP2 (carros PLEGADORA) y CRP, RPL (AUTOPLEGADORA).
 */
const KIOSK_ADDITIONAL_SHELVES: Record<string, string[]> = {
  'PLE': ['CP1', 'CP2', 'CAM', 'CRP', 'RPL', 'ARO'],
};

export const getWmsSectionForShelf = (shelfCode?: string | null) => {
  const code = normalize(shelfCode);
  return WMS_SHELF_SECTION[code] || 'OTROS';
};

/**
 * Resuelve las secciones accesibles para una sección primaria.
 * Incluye la sección primaria + cualquier sección adicional del mapa.
 */
function getAccessibleSections(primarySection: string): string[] {
  const accessible = [normalize(primarySection)];
  const additional = CROSS_SECTION_ACCESS[normalize(primarySection)];
  if (additional) {
    accessible.push(...additional.map(normalize));
  }
  return accessible;
}

/** Valida que el actor puede operar sobre la estantería indicada (shelfOperate / pickup). */
export const assertActorMayOperateShelf = (
  actor: OperationalActor,
  shelfCode: string,
) => {
  const shelf = normalize(shelfCode);
  if (!shelf) {
    throw new functions.https.HttpsError('invalid-argument', 'shelfCode requerido.');
  }

  if (actor.role === 'CALIDAD' && shelf !== 'CAL') {
    throw new functions.https.HttpsError(
      'permission-denied',
      'Calidad solo puede operar la estantería CAL.',
    );
  }

  if (actor.role === 'OPERARIO') {
    const assignedShelfUpper = normalize(actor.assignedShelf);
    if (!assignedShelfUpper) {
      throw new functions.https.HttpsError('permission-denied', 'Operario sin estantería asignada.');
    }

    // Puede operar en su estantería principal
    if (assignedShelfUpper === shelf) return;

    // PRE/MEC/PME comparten ubicación física (vista combinada 'PRE'). Un operario
    // asignado a cualquiera de ellas puede operar las tres — al retirar/ubicar, el
    // frontend resuelve la estantería física real (PRE o MEC), que puede no coincidir
    // literalmente con device.assignedShelf aunque sea la misma estantería.
    if (canonicalizeShelf(assignedShelfUpper) === canonicalizeShelf(shelf)) return;

    // Puede operar en las estanterías adicionales configuradas en el dispositivo
    // (device.allowedShelves) — fuente de verdad única, igual que el frontend.
    const deviceAllowed = (actor.allowedShelves || []).map((s) => normalize(s));
    if (deviceAllowed.includes(shelf)) return;

    // Materiales de Mecanizado: basta con tener acceso a PRE/MEC/PME (asignada o permitida).
    if (
      MECANIZADO_MATERIAL_SHELVES.has(shelf)
      && [assignedShelfUpper, ...deviceAllowed].some((s) => canonicalizeShelf(s) === 'PRE')
    ) return;

    // Compatibilidad: mapa estático de estanterías adicionales por kiosko.
    const additionalShelves = KIOSK_ADDITIONAL_SHELVES[assignedShelfUpper];
    if (additionalShelves && additionalShelves.includes(shelf)) return;

    throw new functions.https.HttpsError(
      'permission-denied',
      `Operario no autorizado para la estantería ${shelf}.`,
    );
  }

  if (actor.role === 'JEFE_SECCION') {
    const actorSection = normalizeLegacySection(actor.section) || normalize(actor.section);
    const shelfSection = normalize(getWmsSectionForShelf(shelf));

    if (!actorSection) {
      throw new functions.https.HttpsError(
        'permission-denied',
        'Jefe sin sección asignada.',
      );
    }

    const accessibleSections = getAccessibleSections(actorSection);
    if (!accessibleSections.includes(shelfSection)) {
      throw new functions.https.HttpsError(
        'permission-denied',
        'No puedes operar estanterías fuera de tu sección.',
      );
    }
  }
};

export const getUserContext = async (
  context: functions.https.CallableContext,
): Promise<UserContext> => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuario no autenticado.');
  }

  const uid = context.auth.uid;
  const claimedRole = typeof context.auth.token.role === 'string' ? context.auth.token.role : '';
  const claimedSection = typeof context.auth.token.section === 'string' ? context.auth.token.section : null;
  const email = typeof context.auth.token.email === 'string' ? context.auth.token.email : null;

  if (claimedRole) {
    return {
      uid,
      role: normalizeRole(claimedRole),
      email,
      section: claimedSection,
    };
  }

  const userDoc = await admin.firestore().collection('usuarios').doc(uid).get();
  const userData = userDoc.exists ? userDoc.data() : null;
  const role = typeof userData?.role === 'string' ? normalizeRole(userData.role) : '';
  const section = typeof userData?.section === 'string' ? userData.section : null;
  const docEmail = typeof userData?.email === 'string' ? userData.email : email;

  return {
    uid,
    role,
    email: docEmail,
    section,
  };
};

export const requireAllowedRoles = async (
  context: functions.https.CallableContext,
  allowedRoles: string[],
): Promise<UserContext> => {
  const user = await getUserContext(context);
  if (!allowedRoles.includes(user.role)) {
    throw new functions.https.HttpsError('permission-denied', 'No tienes permisos para esta operacion.');
  }
  return user;
};

export const resolveOperationalActor = async (
  context: functions.https.CallableContext,
  session?: {
    role?: string;
    deviceId?: string;
    operarioId?: string;
    operarioName?: string;
  },
): Promise<OperationalActor> => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuario no autenticado.');
  }

  const provider = context.auth.token.firebase?.sign_in_provider;
  if (provider !== 'anonymous') {
    return getUserContext(context);
  }

  const role = normalizeRole(session?.role);
  const deviceId = String(session?.deviceId || '').trim();
  const operarioId = String(session?.operarioId || '').trim();
  const operarioName = String(session?.operarioName || '').trim();

  // Una sesión anónima solo puede ser OPERARIO o CARRETILLERO de un dispositivo
  // registrado. CALIDAD, ADMIN y SUPERADMIN entran siempre con su cuenta de email
  // (antes CALIDAD se aceptaba anónima con cualquier operarioId y sin dispositivo:
  // cualquiera podía cambiar reprocesos u operar CAL; la app nunca creaba esa sesión).
  if (!['OPERARIO', 'CARRETILLERO'].includes(role) || !deviceId || !operarioId) {
    throw new functions.https.HttpsError('permission-denied', 'Sesion operativa anonima invalida.');
  }

  const deviceDoc = await admin.firestore().collection('dispositivos').doc(deviceId).get();
  if (!deviceDoc.exists) {
    throw new functions.https.HttpsError('permission-denied', 'Dispositivo no registrado.');
  }

  const device = deviceDoc.data() as {
    type?: string; active?: boolean; assignedShelf?: string | null; allowedShelves?: string[] | null;
    kioskKeyHash?: string | null; boundUids?: string[];
  };
  if (device.active === false) {
    throw new functions.https.HttpsError('permission-denied', 'Dispositivo desactivado.');
  }
  assertSessionOwnsDevice(context, deviceId, device);

  if (role === 'CARRETILLERO' && device.type !== 'CARRETILLERO') {
    throw new functions.https.HttpsError('permission-denied', 'El dispositivo no es de carretillero.');
  }

  return {
    uid: context.auth.uid,
    role,
    email: null,
    section: role === 'OPERARIO' ? getWmsSectionForShelf(device.assignedShelf) : null,
    deviceId,
    assignedShelf: device.assignedShelf || null,
    allowedShelves: Array.isArray(device.allowedShelves) ? device.allowedShelves : null,
    operarioId,
    operarioName: operarioName || operarioId,
  };
};
