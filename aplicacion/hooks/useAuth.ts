import { useState, useEffect, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInAnonymously,
  signOut,
  setPersistence,
  browserLocalPersistence,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { signInWithFlexiblePassword } from '../lib/auth/flexiblePasswordSignIn';
import { fetchDeviceConfig, sendDeviceHeartbeat } from '../lib/api/deviceApi';
import {
  type UserRole,
  type UserDoc,
  type DeviceDoc,
  type WarehouseSection,
  COLLECTIONS,
} from '../lib/firestoreSchema';
import { type Operario } from '../lib/api/operarioApi';
import {
  AUTH_SESSION_CHANGED_EVENT,
  AUTH_STORAGE_KEYS,
  clearAllSessionData,
  readGuestSession,
  writeGuestSession,
  getOrCreateDeviceId,
} from '../domain/auth/authStorage';
import {
  canEditReprocesses as resolveCanEditReprocesses,
  canViewReprocessCosts as resolveCanViewReprocessCosts,
} from '../domain/reprocesos/reprocesosVisibility';
import { resolveCapabilities } from '../domain/auth/authCapabilities';
import { SECTION_TO_SHELF, resolveAssignedShelfForRole, normalizeLegacySection } from '../domain/auth/sectionShelf';
import type { AuthMethod } from '../domain/auth/authTypes';

// ── Auth resolved-state cache (for offline startup resilience) ────────────────

const AUTH_RESOLVED_CACHE_KEY = 'wms-auth-resolved-v1';

type AuthResolvedCache = {
  uid: string;
  role: UserRole;
  section: WarehouseSection | null;
  displayName: string;
  email: string;
  deviceMode: AuthMode;
};

const readAuthResolvedCache = (): AuthResolvedCache | null => {
  try {
    const raw = localStorage.getItem(AUTH_RESOLVED_CACHE_KEY);
    return raw ? (JSON.parse(raw) as AuthResolvedCache) : null;
  } catch { return null; }
};

const writeAuthResolvedCache = (data: AuthResolvedCache) => {
  try { localStorage.setItem(AUTH_RESOLVED_CACHE_KEY, JSON.stringify(data)); } catch {}
};

const clearAuthResolvedCache = () => {
  try { localStorage.removeItem(AUTH_RESOLVED_CACHE_KEY); } catch {}
};

// ─────────────────────────────────────────────────────────────────────────────

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const signInAnonymouslyWithRetry = async () => {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await signInAnonymously(auth);
    } catch (error: any) {
      lastError = error;
      const code = String(error?.code || '');
      if (code !== 'auth/operation-not-allowed' || attempt === 2) {
        throw error;
      }
      await wait(500 * (attempt + 1));
    }
  }
  throw lastError;
};

type GuestSession = {
  operarioId: string;
  operario: Operario | null;
  role: UserRole;
  section?: WarehouseSection;
  guest: true;
  assignedShelf: string | null;
  kioskId: string | null;
  displayName: string;
  confirmedKiosk?: boolean; // set to true only by detectMode after backend confirmation
};

/** Kiosko registrado: su nombre firma las operaciones ("Kiosko Soldadura"). */
interface KioskDeviceIdentity { deviceId: string; name: string }

const buildGuestSession = (
  role: UserRole,
  section?: WarehouseSection,
  kioskId?: string | null,
  deviceAssignedShelf?: string | null,
  kioskDevice?: KioskDeviceIdentity | null,
): GuestSession => {
  const assignedShelf = resolveAssignedShelfForRole(role, section, kioskId, deviceAssignedShelf);
  // Los kioskos no identifican al operario: al menos queda en el historial QUÉ
  // kiosko hizo cada movimiento (antes todo salía como "Operario Desarrollo").
  if (role === 'OPERARIO' && kioskDevice?.name) {
    return {
      operarioId: `kiosk-${kioskDevice.deviceId}`,
      operario: { id: kioskDevice.deviceId, name: kioskDevice.name, department: section || 'MECANIZADO', active: true },
      role,
      section,
      guest: true,
      assignedShelf,
      kioskId: kioskId || null,
      displayName: kioskDevice.name,
    };
  }
  const displayNameByRole: Record<UserRole, string> = {
    OPERARIO: 'Operario Desarrollo',
    CARRETILLERO: 'Carretillero Desarrollo',
    JEFE_SECCION: 'Jefe Desarrollo',
    CALIDAD: 'Calidad Desarrollo',
    ADMIN: 'Admin Desarrollo',
    SUPERADMIN: 'Superadmin Desarrollo',
    SOLO_VISUAL: 'Solo Visual Desarrollo',
    RECEPCIONES: 'Recepciones',
  };

  return {
    operarioId: `dev-${role.toLowerCase()}`,
    operario: role === 'OPERARIO'
      ? { id: '9999', name: displayNameByRole[role], department: section || 'MECANIZADO', active: true }
      : null,
    role,
    section,
    guest: true,
    assignedShelf,
    kioskId: kioskId || null,
    displayName: displayNameByRole[role],
  };
};

export type AuthMode = 'kiosk' | 'carretillero' | 'admin' | 'unassigned' | 'loading';

export interface AuthState {
  loading: boolean;
  firebaseUser: User | null;
  role: UserRole | null;
  section: WarehouseSection | null;
  operario: Operario | null;
  operarioId: string | null;
  displayName: string;
  email: string | null;
  isKioskSession: boolean;
  assignedShelf: string | null;
  kioskId: string | null;
  deviceMode: AuthMode;
  authMethod: AuthMethod | null;
  error: string | null;
}

const buildSignedOutState = (prev: AuthState): AuthState => ({
  ...prev,
  loading: false,
  firebaseUser: null,
  role: null,
  section: null,
  operario: null,
  operarioId: null,
  displayName: '',
  email: null,
  isKioskSession: false,
  assignedShelf: null,
  kioskId: null,
  authMethod: null,
  error: null,
});

const getDeviceConfig = async (deviceId: string): Promise<DeviceDoc | null> => {
  // Only bypass device lookup on true localhost (not on LAN/intranet IPs in production).
  // Devices deployed on private networks (10.x, 192.168.x) must resolve their real config.
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return {
      type: 'CARRETILLERO',
      assignedShelf: null,
      name: 'Dispositivo Desarrollo',
      lastSeen: new Date().toISOString(),
      active: true,
    };
  }

  // null = el servidor respondió que el dispositivo NO está registrado. Un fallo de red o del
  // servidor se lanza como error: quien llama no debe confundirlo con "no registrado".
  const result = await fetchDeviceConfig(deviceId);
  if (result.exists && result.device) return result.device;
  return null;
};

// Retry helper con backoff exponencial
const resolveUserProfileWithRetry = async (
  user: User,
  maxRetries: number = 3
): Promise<UserDoc | null> => {
  let lastError: unknown = null;

  for (let retries = 0; retries < maxRetries; retries += 1) {
    try {
      const snap = await getDoc(doc(db, COLLECTIONS.USERS, user.uid));
      if (snap.exists()) {
        console.log(`[resolveUserProfile] Success on attempt ${retries + 1}`);
        return snap.data() as UserDoc;
      }
      // Document doesn't exist but no error — return null
      return null;
    } catch (e) {
      lastError = e;
      console.warn(`[resolveUserProfile] Attempt ${retries + 1} failed:`, e);

      // No esperar después del último intento
      if (retries < maxRetries - 1) {
        const delayMs = 500 * Math.pow(2, retries); // 500ms, 1s, 2s
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }

  console.error(
    `[resolveUserProfile] Failed after ${maxRetries} attempts:`,
    lastError
  );
  return null;
};

const resolveUserProfile = async (user: User): Promise<UserDoc | null> => {
  return resolveUserProfileWithRetry(user, 3);
};

export const useAuth = () => {
  const deviceId = getOrCreateDeviceId();

  const initialGuestSession = readGuestSession<GuestSession>();
  // Only trust a guest session that was explicitly confirmed by detectMode via the
  // backend (confirmedKiosk: true). Stale sessions from old dev quick-access buttons
  // do NOT have this flag and are ignored, forcing users to authenticate properly.
  const isConfirmedKiosk = initialGuestSession?.confirmedKiosk === true;
  const initialAuthCache = !isConfirmedKiosk ? readAuthResolvedCache() : null;

  const [state, setState] = useState<AuthState>({
    loading: isConfirmedKiosk ? false : true,
    firebaseUser: null,
    role: isConfirmedKiosk ? initialGuestSession!.role : null,
    section: isConfirmedKiosk ? (initialGuestSession!.section ?? null) : null,
    operario: isConfirmedKiosk ? initialGuestSession!.operario : null,
    operarioId: isConfirmedKiosk ? initialGuestSession!.operarioId : null,
    displayName: isConfirmedKiosk ? initialGuestSession!.displayName : (initialAuthCache?.displayName ?? ''),
    email: initialAuthCache?.email ?? null,
    isKioskSession: isConfirmedKiosk,
    assignedShelf: isConfirmedKiosk ? (initialGuestSession!.assignedShelf ?? null) : null,
    kioskId: isConfirmedKiosk ? (initialGuestSession!.kioskId ?? null) : null,
    deviceMode: isConfirmedKiosk ? 'kiosk' : 'loading',
    authMethod: isConfirmedKiosk ? 'guest' : null,
    error: null,
  });

  // Flag: true after onAuthStateChanged fires at least once (auth resolved)
  const [authResolved, setAuthResolved] = useState(false);

  // Se incrementa para volver a consultar el dispositivo tras un fallo de red.
  const [detectRetry, setDetectRetry] = useState(0);

  useEffect(() => {
    if (!authResolved) return;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const detectMode = async () => {
      const existingSession = readGuestSession<GuestSession>();
      let deviceConfig: DeviceDoc | null;
      try {
        deviceConfig = await getDeviceConfig(deviceId);
      } catch (error) {
        if (cancelled) return;
        // Corte de red o servidor sin responder: NO significa "dispositivo no registrado".
        // Se conserva la sesión (un kiosko ya confirmado sigue funcionando) y se reintenta
        // con espera creciente hasta que haya respuesta.
        console.warn('[useAuth] No se pudo consultar el dispositivo; se reintenta', error);
        const delayMs = Math.min(30_000, 2_000 * 2 ** Math.min(detectRetry, 4));
        retryTimer = setTimeout(() => setDetectRetry((n) => n + 1), delayMs);
        setState((prev) => ({ ...prev, loading: false, deviceMode: prev.deviceMode === 'loading' ? 'admin' : prev.deviceMode }));
        return;
      }
      if (cancelled) return;

      // Un usuario autenticado con email (CALIDAD / JEFE_SECCION / ADMIN / ...) NUNCA
      // debe ser reclasificado por el tipo de dispositivo. Su rol proviene de su ficha
      // en `usuarios` (lo resuelve onAuthStateChanged). Aunque el PC esté (auto)
      // registrado como KIOSK, aquí solo ajustamos el deviceMode para el monitor de
      // conexión y conservamos intacta la sesión de email. Sin esto, al recargar en el
      // ordenador de un responsable (p. ej. Calidad), su rol se ponía a null y perdía
      // acceso (reprocesos, operar la estantería) o lo echaba al login.
      if (auth.currentUser && !auth.currentUser.isAnonymous) {
        const mode: AuthMode = deviceConfig && deviceConfig.type !== 'KIOSK'
          ? ((deviceConfig.type.toLowerCase() as AuthMode) || 'admin')
          : 'admin';
        setState((prev) => ({ ...prev, loading: false, deviceMode: mode, error: null }));
        return;
      }

      if (!deviceConfig) {
        // Device not registered: if there's a stale guest session (anonymous user),
        // clear it so the login screen is shown. Email-authenticated users are unaffected.
        if (existingSession && (!auth.currentUser || auth.currentUser.isAnonymous)) {
          clearAllSessionData();
          setState((prev) => ({
            ...prev,
            loading: false,
            deviceMode: 'admin',
            role: null,
            isKioskSession: false,
            authMethod: null,
            assignedShelf: null,
            kioskId: null,
            error: null,
          }));
          return;
        }
        setState((prev) => ({ ...prev, loading: false, deviceMode: 'admin', error: null }));
        return;
      }

      const isKiosk = deviceConfig.type === 'KIOSK';

      if (isKiosk) {
        const potentialShelf = resolveAssignedShelfForRole('OPERARIO', null, deviceConfig.kioskId, deviceConfig.assignedShelf);

        if (potentialShelf) {
          // Build or migrate to a confirmed session
          let confirmedSession: GuestSession;
          // ID leído DESPUÉS de resolver: un kiosko identificado por su clave recibe del
          // servidor su ID real, distinto del aleatorio con el que arrancó el navegador.
          const resolvedDeviceId = getOrCreateDeviceId();
          const kioskDevice = deviceConfig.name ? { deviceId: resolvedDeviceId, name: deviceConfig.name } : null;
          if (
            !existingSession
            || existingSession.role !== 'OPERARIO'
            || existingSession.assignedShelf !== potentialShelf
            // Sesiones antiguas firmadas "Operario Desarrollo" o kiosko renombrado.
            || (kioskDevice && existingSession.displayName !== kioskDevice.name)
            || (kioskDevice && existingSession.operario?.id !== kioskDevice.deviceId)
          ) {
            const session = buildGuestSession('OPERARIO', undefined, deviceConfig.kioskId, deviceConfig.assignedShelf, kioskDevice);
            confirmedSession = { ...session, confirmedKiosk: true };
          } else {
            confirmedSession = { ...existingSession, confirmedKiosk: true };
          }
          writeGuestSession(confirmedSession);
          // Full kiosk state — onAuthStateChanged already ran and cleared role/isKioskSession
          // for sessions that lacked confirmedKiosk, so all auth fields must be set here.
          setState((prev) => ({
            ...prev,
            loading: false,
            deviceMode: 'kiosk',
            role: 'OPERARIO',
            isKioskSession: true,
            authMethod: 'guest',
            assignedShelf: potentialShelf,
            kioskId: deviceConfig.kioskId || null,
            operarioId: confirmedSession.operarioId,
            operario: confirmedSession.operario,
            displayName: confirmedSession.displayName || prev.displayName,
            section: confirmedSession.section || null,
            error: null,
          }));
          return;
        } else {
          // Kiosk without assigned shelf: clear operario session
          if (existingSession?.role === 'OPERARIO') clearAllSessionData();
          setState((prev) => ({
            ...prev,
            loading: false,
            deviceMode: 'kiosk',
            role: null,
            isKioskSession: false,
            authMethod: null,
            assignedShelf: null,
            kioskId: null,
            error: null,
          }));
          return;
        }
      }

      // Non-kiosk device: clear any stale guest/operario session so the login is shown.
      // Email-authenticated users are not affected (auth.currentUser is not anonymous).
      if (existingSession && (!auth.currentUser || auth.currentUser.isAnonymous)) {
        clearAllSessionData();
        setState((prev) => ({
          ...prev,
          loading: false,
          deviceMode: (deviceConfig.type?.toLowerCase() as AuthMode) || 'admin',
          role: null,
          isKioskSession: false,
          authMethod: null,
          assignedShelf: null,
          kioskId: null,
          error: null,
        }));
        return;
      }
      // Non-kiosk with email session: sync role from device config if needed
      if (existingSession && !auth.currentUser?.isAnonymous) {
        const serverRole = deviceConfig.type as UserRole;
        if (serverRole && existingSession.role !== serverRole) {
          writeGuestSession({ ...existingSession, role: serverRole });
        }
      }

      setState((prev) => ({
        ...prev,
        loading: false,
        deviceMode: (deviceConfig.type?.toLowerCase() as AuthMode) || 'admin',
        error: null,
      }));
    };
    detectMode();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [deviceId, authResolved, detectRetry]);

  useEffect(() => {
    // Cada instancia de useAuth mantiene su PROPIA suscripción a onAuthStateChanged.
    // Antes había un singleton module-level que solo actualizaba el estado de la
    // primera instancia; el resto de consumidores (p.ej. el useAuth de UnifiedLogin)
    // se quedaban con loading=true para siempre → botones deshabilitados / login
    // imposible. Múltiples listeners de onAuthStateChanged son seguros: cada uno
    // actualiza su propio estado con el mismo usuario.
    let anonRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let anonAttempts = 0;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
        if (user) anonAttempts = 0;
        if (!user || user.isAnonymous) {
          const session = readGuestSession<GuestSession>();
          // Only apply a guest session that has been confirmed by detectMode via backend.
          // Unconfirmed / stale sessions are ignored — the user must log in with credentials.
          if (session?.confirmedKiosk === true) {
            setAuthResolved(true);
            setState((prev) => ({
              ...prev,
              loading: false,
              firebaseUser: user,
              role: session.role,
              section: session.section || null,
              operario: session.operario,
              operarioId: session.operarioId,
              assignedShelf: session.assignedShelf || prev.assignedShelf,
              kioskId: session.kioskId || prev.kioskId,
              displayName: session.displayName || session.operario?.name || '',
              isKioskSession: true,
              authMethod: 'guest',
              error: null,
            }));
            return;
          }

          // No user yet: trigger anonymous sign-in so Firestore reads and Cloud
          // Functions get an auth token. CRUCIAL: do NOT mark auth as resolved here —
          // wait for onAuthStateChanged to re-fire with the anonymous user, so that
          // detectMode runs WITH a valid token. resolveDeviceConfig throws
          // 'unauthenticated' without it, which previously left fresh kiosks stuck on
          // the login screen until a manual reload (race: detectMode ran before the
          // anonymous sign-in completed and never re-ran).
          if (!user) {
            try {
              await signInAnonymously(auth);
              return; // re-fires onAuthStateChanged with the anonymous user
            } catch (anonError) {
              // Anonymous auth disabled: fall through and mark resolved so the app
              // can degrade to the login screen.
              // Si fue un corte de red, se vuelve a intentar sola con espera creciente: antes el
              // kiosko se quedaba en el login hasta que alguien pulsaba F5.
              const authCode = (anonError as { code?: string } | null)?.code;
              if (authCode === 'auth/network-request-failed' || authCode === 'auth/internal-error') {
                anonAttempts += 1;
                const delayMs = Math.min(30_000, 2_000 * 2 ** Math.min(anonAttempts, 4));
                if (anonRetryTimer) clearTimeout(anonRetryTimer);
                anonRetryTimer = setTimeout(() => { void signInAnonymously(auth).catch(() => undefined); }, delayMs);
              }
            }
          }

          setAuthResolved(true);
          setState((prev) => ({
            ...prev,
            loading: false,
            firebaseUser: user,
            role: null,
            section: null,
            displayName: '',
            isKioskSession: false,
            authMethod: null,
            error: null,
          }));
          return;
        }

        setAuthResolved(true);
        const userData = await resolveUserProfile(user);

        // If Firestore returned nothing (cold cache + offline), fall back to localStorage cache
        const cachedForThisUser = initialAuthCache?.uid === user.uid ? initialAuthCache : null;
        const resolvedRole = userData?.role || cachedForThisUser?.role || null;
        const resolvedSection = normalizeLegacySection(userData?.section || cachedForThisUser?.section || null);
        const resolvedDisplayName = userData?.displayName || cachedForThisUser?.displayName || user.email || '';

        // Update cache whenever we have a good profile (online or Firestore cached)
        if (resolvedRole) {
          setState((prev) => {
            writeAuthResolvedCache({
              uid: user.uid,
              role: resolvedRole,
              section: resolvedSection,
              displayName: resolvedDisplayName,
              email: user.email || '',
              deviceMode: prev.deviceMode || 'admin',
            });
            return prev;
          });
        }

        const emailAssignedShelf = resolveAssignedShelfForRole(resolvedRole, resolvedSection);

        setState((prev) => ({
          ...prev,
          loading: false,
          firebaseUser: user,
          role: resolvedRole,
          section: resolvedSection,
          displayName: resolvedDisplayName,
          email: user.email,
          isKioskSession: false,
          authMethod: 'email',
          assignedShelf: emailAssignedShelf ?? prev.assignedShelf,
          error: resolvedRole ? null : 'Usuario no configurado',
        }));
    });

    return () => {
      if (anonRetryTimer) clearTimeout(anonRetryTimer);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const syncGuestSession = () => {
      const session = readGuestSession<GuestSession>();
      // Only restore sessions confirmed by detectMode (confirmedKiosk). Without this
      // check a stale/unconfirmed session arriving via a cross-tab `storage` event
      // would silently re-authenticate, bypassing the mandatory-auth guard enforced
      // in onAuthStateChanged.
      if (session?.confirmedKiosk === true) {
        setState((prev) => ({
          ...prev,
          loading: false,
          firebaseUser: auth.currentUser,
          role: session.role,
          section: session.section || null,
          operario: session.operario,
          operarioId: session.operarioId,
          assignedShelf: session.assignedShelf || prev.assignedShelf,
          kioskId: session.kioskId || prev.kioskId,
          displayName: session.displayName || session.operario?.name || '',
          email: auth.currentUser?.email || null,
          isKioskSession: true,
          authMethod: 'guest',
          error: null,
        }));
        return;
      }

      if (!auth.currentUser) {
        setState((prev) => buildSignedOutState(prev));
      }
    };

    window.addEventListener(AUTH_SESSION_CHANGED_EVENT, syncGuestSession);
    window.addEventListener('storage', syncGuestSession);

    return () => {
      window.removeEventListener(AUTH_SESSION_CHANGED_EVENT, syncGuestSession);
      window.removeEventListener('storage', syncGuestSession);
    };
  }, []);

  const loginAsGuest = useCallback(async (role: UserRole, section?: WarehouseSection) => {
    setState((prev) => ({ ...prev, loading: true }));
    try {
      // Calidad y administración entran siempre con su cuenta (el servidor rechaza
      // sesiones anónimas con esos roles).
      if (!['OPERARIO', 'CARRETILLERO'].includes(role)) {
        setState((prev) => ({
          ...prev,
          loading: false,
          error: 'Este perfil requiere acceso con cuenta autorizada.',
        }));
        return false;
      }
      clearAllSessionData();
      try {
        await signOut(auth);
      } catch {
        // no-op if there is no Firebase session
      }

      // Asegurar persistencia local antes de auth anónima
      await setPersistence(auth, browserLocalPersistence);

      // Try Firebase Anonymous Auth, but allow fallback to localStorage-only guest session
      try {
        await signInAnonymouslyWithRetry();
      } catch (authError: any) {
        const code = String(authError?.code || '');
        if (code === 'auth/operation-not-allowed') {
          console.warn('[loginAsGuest] Anonymous Auth disabled in Firebase. Using localStorage-only guest session.');
        } else {
          throw authError;
        }
      }

      const session = buildGuestSession(role, section, state.kioskId, role === 'OPERARIO' ? state.assignedShelf : undefined);

      console.log('[loginAsGuest] session:', session);
      writeGuestSession(session);
      setState((prev) => ({
        ...prev,
        loading: false,
        firebaseUser: null,
        role,
        section: section || null,
        operario: session.operario,
        operarioId: session.operarioId,
        assignedShelf: session.assignedShelf,
        kioskId: session.kioskId || prev.kioskId,
        displayName: session.displayName,
        isKioskSession: true,
        authMethod: 'guest',
        error: null,
      }));
      console.log('[loginAsGuest] Setting assignedShelf to:', session.assignedShelf);
      return true;
    } catch (error: any) {
      localStorage.removeItem(AUTH_STORAGE_KEYS.GUEST_SESSION);
      const code = String(error?.code || '');
      const message = code
        ? `Error al iniciar acceso rapido (${code}).`
        : 'Error al iniciar sesion de desarrollo';
      setState((prev) => ({ ...prev, loading: false, error: message }));
      return false;
    }
  }, [state.kioskId]);

  const loginWithEmail = useCallback(async (email: string, password: string, _rememberMe: boolean = true) => {
    setState((prev) => ({ ...prev, loading: true }));
    try {
      clearAllSessionData();

      // Siempre persistir localmente — entorno industrial no puede perder sesión del trabajador
      // El parámetro _rememberMe se ignora (siempre true) por compatibilidad
      await setPersistence(auth, browserLocalPersistence);

      await signInWithFlexiblePassword(auth, email, password);
      // onAuthStateChanged will fire and set authMethod: 'email'
      return true;
    } catch (e: any) {
      const msg = e?.code === 'auth/invalid-credential'
        ? 'Credenciales incorrectas'
        : 'Error de conexión. Comprueba tu red.';
      setState((prev) => ({ ...prev, loading: false, error: msg }));
      return false;
    }
  }, []);

  const logout = useCallback(async () => {
    clearAllSessionData();
    clearAuthResolvedCache();
    try {
      await signOut(auth);
    } catch {
      /* no-op if not signed in */
    }
    // Reset state — onAuthStateChanged will also fire (null user, no guest session)
    setState((prev) => buildSignedOutState(prev));
  }, []);

  const isAuthenticated =
    (state.firebaseUser !== null && state.role !== null) || state.isKioskSession;

  return {
    ...state,
    loginAsGuest,
    loginWithEmail,
    logout,
    isAuthenticated,
    canEditCarts:
      state.role === 'CARRETILLERO' ||
      state.role === 'ADMIN' ||
      state.role === 'SUPERADMIN',
    capabilities: resolveCapabilities(state.role, state.authMethod, state.assignedShelf),
    canEditReprocesses: resolveCanEditReprocesses(state.role, state.authMethod),
    canViewReprocessCosts: resolveCanViewReprocessCosts(state.role, state.authMethod),
    deviceId,
  };
};


