# Rendimiento y seguridad — revisión del 17/11/2026

Rama: `mejora/rendimiento-seguridad` (desde `main` 9b0d605). **No desplegado.**
Objetivo pedido por Dani: que la app vaya más rápida y sea más segura **sin cambiar ningún funcionamiento**.
Todo lo que cambiaría algo para los usuarios está en la sección 5 como propuesta, sin aplicar.

## 1. Causas de la lentitud encontradas

| Causa | Efecto en planta |
|---|---|
| Las funciones (API) estaban en EE. UU. (`us-central1`) y Firestore está en Europa (`eur3`) | Cada ubicar, retirar o mover cruzaba el Atlántico al llamar a la función y otra vez en cada lectura y escritura de la transacción. Es la causa principal del «piensa mucho». |
| `/assets/**` se servía con `no-store` | Cada kiosko volvía a descargar todo el JavaScript (unos 410 KB comprimidos) en cada carga, y el service worker lo redescargaba en segundo plano en cada petición. |
| Bucle de lecturas en el kiosko | Si el dispositivo no tiene `allowedShelves`, cada render creaba una lista vacía nueva y el kiosko volvía a leer su configuración de Firestore y a repintarse sin parar. |
| Lectura de la colección `items` entera en cada inicio de sesión | Incluye los items inactivos, que nunca se borran: crece sin límite. |
| Arranque en frío de las funciones | Todas las funciones cargaban los SDK de Google Vision y de Anthropic aunque solo los usan el OCR y el conteo. |
| El lector QR (html5-qrcode, 375 KB) se cargaba al abrir el kiosko | Aunque no se use la cámara. |
| Listener de 200 avisos de recogida en el motor del kiosko | Solo usaba las funciones de crear avisos; cada cambio de la cola repintaba el kiosko entero. |
| Auditoría de caché cada 5 s en todos los kioskos | Recorría todo el localStorage aunque el panel de depuración estuviera oculto. |
| Copia de todos los items activos en localStorage en cada cambio de la nave | Bloqueaba el hilo principal de las tablets. |

## 2. Cambios hechos (sin cambio funcional)

| Fichero | Cambio |
|---|---|
| `firebase.json` | `/assets/**` con `public, max-age=31536000, immutable` (los nombres llevan hash). `index.html`, `version.json` y el service worker siguen sin caché. Cabeceras nuevas en todo: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`. |
| `aplicacion/public/firebase-messaging-sw.js` | `/assets/` se sirve desde la caché sin redescargarlo en segundo plano. |
| `aplicacion/index.html` | El aviso de error global usa `textContent` en lugar de `innerHTML` (mismo texto). |
| `aplicacion/hooks/useDeviceConfig.ts` | Listas vacías estables: se acaba el bucle de lecturas del kiosko. |
| `aplicacion/components/common/OfflineDebugPanel.tsx` | La auditoría de caché solo se monta con `?debug`. |
| `aplicacion/components/kiosk/TraerArticuloModal.tsx`, `components/admin/AdminShelfBrowser.tsx`, `lib/idlePrefetch.ts` | El lector QR sale de la carga inicial y se precarga cuando el navegador queda ocioso: la cámara abre igual de rápido y funciona sin conexión. |
| `aplicacion/lib/chunkReload.ts`, `index.tsx` | Si una sesión abierta antes de un despliegue pide un trozo de JavaScript que ya no existe, la app se recarga sola (como mucho una vez por minuto). El service worker no guarda como asset una respuesta HTML. |
| `aplicacion/hooks/usePickupQueue.ts`, `hooks/useOperativeShelf.ts` | Opción `subscribe: false`: el motor del kiosko ya no abre el listener de la cola. |
| `aplicacion/hooks/useInitializeCriticalData.ts` | Sin lectura completa de `items` (el listener de items activos rellena la misma caché). Se mantiene la precarga offline de estanterías, ubicaciones y configuración, con 5 s de retraso, leyendo `shelves` una sola vez y sin copiarla a localStorage (nadie la leía de ahí). |
| `aplicacion/lib/offline/bidirectionalSync.ts` | La caché de items del buscador offline se guarda como mucho cada 2 s con el último dato (el primero, al momento). Las copias viejas `wms-shelves/config/locations-cache` se borran al iniciar sesión. |
| `aplicacion/vite.config.ts` | En producción se quitan `console.log` y `console.debug` (sacaban la sesión y los QR leídos por consola). |
| `aplicacion/lib/firebase/index.ts`, `components/app/SetUrgencyModal.tsx` | La app llama a las funciones en `europe-west1`. |
| `servidor/src/regions.ts` (nuevo) y las 29 funciones `onCall` | Se despliegan en `us-central1` y `europe-west1` a la vez. Los 8 disparadores de Firestore, las 2 tareas programadas y las 2 funciones HTTP no se tocan (en dos regiones se ejecutarían dos veces). |
| `servidor/src/ocr.ts`, `servidor/src/pieceCounter.ts` | Los SDK de Vision y Anthropic se cargan solo al usarlos. `maxInstances: 5` por región (10 en total) como tope de coste. |
| `.gitignore` | Ignora `**/.env`, `**/.env.local`, `**/.env.*.local`. |

Comprobado en local: `npm run typecheck` limpio, 115/115 tests, `npm run build` de la app y `tsc` del servidor sin errores.
Las 29 `onCall` compiladas declaran las dos regiones y ningún disparador quedó en Europa.
Carga del servidor en frío medida en este PC: 225 ms sin los SDK pesados, frente a 250-520 ms más con ellos (en Cloud Functions con 256 MB la diferencia es mayor).
**No probado en navegador contra datos reales**: la app de desarrollo apunta a producción.

## 3. Cómo desplegar (solo con permiso expreso de Dani)

Orden obligatorio, desde la raíz del repositorio. Antes, `.claude/project/DEPLOY_CHECKLIST.md`.

1. Funciones primero, para que existan en Europa antes de que la app las llame:
   `firebase deploy --only functions --project gestion-de-estanterias`
   Debe crear las copias en `europe-west1` y actualizar las de `us-central1`. No debe proponer borrar ninguna función; si lo propone, cancelar.
2. Comprobar en la consola de Firebase (Functions) que `shelfOperate` aparece en las dos regiones y que las funciones de
   `europe-west1` permiten invocación pública (`allUsers`, como las de EE. UU.); una política de la organización podría impedirlo.
   **No desplegar el Hosting si falla este paso**: la app nueva no podría llamar a la API.
3. App: `cd aplicacion` y `npm run build`; después, desde la raíz, `firebase deploy --only hosting --project gestion-de-estanterias`.
   Los kioskos detectan la versión nueva por `version.json` y se recargan solos.
4. Nada que hacer en los kioskos: Prensas y Mecanizado siguen entrando con su ID fijo (`?kiosko=`), como antes.
   La clave de kiosko (sección 7) es opcional y solo se usa si algún día se pone en un PC.
5. Probar en un kiosko: ubicar, retirar, mover, solicitar recogida, buscar y abrir el lector QR.
6. Reglas de Firestore, **las últimas** y cuando TODOS los kioskos y tablets hayan cerrado y vuelto a abrir la app al menos una vez desde el paso 1 (lo seguro: al día siguiente, tras el reinicio de los kioskos). Un equipo que siga con la app abierta desde antes tiene un permiso sin el ID de dispositivo y, con las reglas nuevas, dejaría de ver datos hasta recargar:
   `firebase deploy --only firestore:rules --project gestion-de-estanterias`.
   Exigen el claim `deviceId`, que los kioskos reciben al recargar. Si se despliegan antes, un kiosko que no haya
   recargado pierde la lectura hasta que se recargue. Si algún kiosko se queda sin datos tras este paso: recargarlo.

## 4. Vuelta atrás

- App: consola de Firebase, Hosting, historial de versiones, «Revertir» a la anterior. Es inmediato.
  Las funciones de `us-central1` siguen desplegadas, así que la versión anterior funciona sin tocar nada más.
- Funciones: volver a desplegar `main` (`git checkout main` en un clon limpio y repetir el paso 1).
- Código: `git revert` de los commits de esta rama.

**Fase 2 (más adelante):** cuando las métricas de las funciones de `us-central1` lleven unos días a cero (todos los kioskos con la versión nueva),
quitar `'us-central1'` de `CALLABLE_REGIONS` en `servidor/src/regions.ts` y desplegar las funciones; la CLI pedirá borrar las de EE. UU.

## 5. Propuestas pendientes de decisión (cambian algo o tienen coste)

| Prioridad | Qué | Por qué no se aplicó |
|---|---|---|
| ~~CRÍTICA~~ | Calidad anónima. | **Resuelto** (sección 7). |
| CRÍTICA (riesgo aceptado) | IDs fijos de Prensas y Mecanizado en el JavaScript público. | Dani decidió el 17/11/2026 dejarlos como estaban: esos PCs no tienen carpeta del kiosko donde poner la clave. La clave queda lista para cuando se quiera. |
| ALTA | `shelfOperate` y `pickupQueueOperate` sin lista de roles permitidos (SOLO_VISUAL o una cuenta sin ficha podrían operar). | Hay que confirmar antes qué hace RECEPCIONES. |
| ALTA | `storage.rules`: cualquier sesión, también anónima, puede leer, subir y borrar fotos; admite SVG. | Cambia quién puede subir fotos. |
| ALTA | OCR y conteo sin límite por usuario ni App Check (riesgo de factura). Ya tienen tope de instancias. | App Check exige registrar la app y los kioskos. |
| MEDIA | `resolveLoginEmail` sin sesión (enumeración de usuarios); contraseña probada en minúsculas y mayúsculas. | Cambia el inicio de sesión. |
| MEDIA | El `operarioId` del payload sustituye al actor real en el historial; chat con `senderRole` puesto por el cliente; jefes que editan notas de otras secciones; claim `validatedDevice` que nunca se retira. | Cambian permisos o atribuciones. |
| MEDIA | CSP. Empezar en modo solo informe. | Puede romper la cámara o Firebase si está mal. |
| Rendimiento | `minInstances: 1` en `shelfOperate` (sin arranques en frío) y más memoria. | Coste fijo mensual. |
| Rendimiento | Un solo `useAuth` compartido (hoy 4 instancias y 4 llamadas a `resolveDeviceConfig` al arrancar); quitar el `getDoc` previo a cada operación; `React.memo` en la rejilla; fuentes alojadas en local. | Más riesgo de regresión o requieren descargar ficheros; mejor en una segunda fase con pruebas en un kiosko. |
| Dependencias | `firebase-admin` 12 → 13 y `firebase-functions` 5 → 6 (vulnerabilidades altas en dependencias del servidor). | Saltos de versión mayor: hay que probar todas las funciones. |
| Operación | Firestore de producción con la protección contra borrado y la recuperación a un punto en el tiempo (PITR) desactivadas. | Cambio de configuración de producción (PITR tiene coste). |

Otros hallazgos sin relación con la velocidad: `productionOperate` y `userPushReport` dependen de un claim `token.role` que nadie asigna, así que siempre deniegan;
`useGlobalSearchWithCache.ts:305` sobrescribe la caché offline de items con el resultado de la última búsqueda.

## 6. Riesgos residuales

- Mientras convivan las dos regiones, cada `onCall` existe dos veces: sin efecto en los datos (es la misma lógica sobre el mismo Firestore), pero cuenta doble en la lista de funciones.
- La caché offline del buscador puede ir hasta 2 s por detrás si la tablet se apaga justo después de un cambio.
- Si se abre el lector QR en los primeros segundos tras cargar la app, antes de la precarga, hay una espera breve mientras se descarga.
- Las cachés nuevas solo valen para Firebase Hosting; si el WMS pasa al servidor local, hay que poner las mismas cabeceras allí.

## 7. Arreglo de los dos fallos críticos (17/11/2026)

Producción comprobada antes del cambio: la app publicada (build del 26/10/2026 12:39) es `main` 9b0d605. Coinciden los 56
ficheros, salvo la configuración de Firebase incrustada. Las 40 funciones desplegadas coinciden en nombre, tipo, región y memoria.

**Crítico 1, Calidad anónima.** `servidor/src/authz.ts`: una sesión anónima ya solo puede ser OPERARIO o CARRETILLERO de un
dispositivo registrado. Calidad, administración y superadministración entran siempre con su cuenta. La app nunca creaba
sesiones anónimas de Calidad, así que nadie nota el cambio.

**Crítico 2, IDs de kiosko públicos.**
- **Decisión de Dani (17/11/2026):** los IDs fijos de Prensas y Mecanizado (`authStorage.ts`, `?kiosko=`) se mantienen como estaban,
  porque esos PCs no tienen carpeta del kiosko donde poner la clave. Ese riesgo sigue abierto. Cuando un PC tenga clave, quitar su ID de la lista.
- Los navegadores nuevos usan un ID aleatorio criptográfico.
- Cada kiosko de PC puede tener una **clave secreta** propia (`servidor/src/deviceKeys.ts`). Va en su `KIOSKO_LANZAR.bat` tras `#clave=`;
  esa parte de la URL el navegador no la envía nunca por la red. La app la quita de la barra al arrancar. En Firestore solo se
  guarda su hash SHA-256.
- Cada dispositivo recuerda las sesiones que lo usan (`boundUids`, las 5 últimas; `servidor/src/deviceBinding.ts`). Su sesión recibe
  el claim `deviceId`, y las funciones y las reglas comprueban que opera **su** dispositivo.
- En un dispositivo con clave, su ID solo ya no sirve: hace falta la clave o una sesión que ya se identificó con ella.
- Al cambiar la clave o pulsar «Desvincular sesiones», las sesiones anteriores pierden los permisos.
- «Quitar clave» devuelve el dispositivo a como estaba: identificado solo por su ID.
- Tablets y kioskos sin clave siguen funcionando como hoy. Su ID es aleatorio y no es público.

Pruebas: `cd servidor` y `npm run test:seguridad` (14 casos con Firebase falso en memoria, también los negativos: ID público sin clave,
clave equivocada, token de otro dispositivo, Calidad anónima, roles sin permiso, quitar clave); en `aplicacion`, `npm test` (incluye los IDs fijos).
Los lanzadores `KIOSKO_*.bat` se dejaron como en producción.

Riesgos que quedan:
- Los IDs de Prensas y Mecanizado siguen siendo públicos (riesgo aceptado por Dani): quien los conozca puede operar como esos kioskos.
- Una clave por PC: si dos PCs comparten la misma, se van expulsando y el expulsado falla hasta 1 hora o hasta reiniciarse.
- En el PC del kiosko la clave se puede ver: en el `.bat`, con F12 y en la línea de comandos de Chrome. Quien tenga el PC en la mano ya
  puede usar el kiosko, pero conviene que Informática aplique en esos PCs las políticas de Chrome `DeveloperToolsAvailability=2` y
  `URLBlocklist` de `chrome://*`, y quite permisos de lectura del `.bat` a usuarios que no sean administradores.
- Una sesión que ya tenía la clave podría conservar la lectura si coincide al milisegundo con un cambio de clave. Las operaciones no:
  el servidor comprueba el vínculo en cada una.

### Poner la clave a un kiosko de PC (opcional, solo si el PC tiene `KIOSKO_LANZAR.bat`)

1. En cualquier PC, entrar en la app como SUPERADMIN: Administración, pestaña Dispositivos.
2. En el kiosko (por ejemplo «Kiosko Prensas»), pulsar **Generar clave** y aceptar.
3. Pulsar **Copiar línea**. Se copia algo como `set CLAVE=xxxxxxxx...`. La clave no se vuelve a mostrar.
4. En el PC del kiosko: cerrar el kiosko (Ctrl+C en la ventana negra o `KIOSKO_DETENER.bat`).
5. Abrir `KIOSKO_LANZAR.bat` con el Bloc de notas (clic derecho, Editar) y cambiar:
   - la línea `set APP_URL=...` por `set APP_URL=https://gestion-de-estanterias.web.app/?kiosko=%SECCION%#clave=%CLAVE%`;
   - justo encima, añadir la línea copiada (`set CLAVE=...`);
   - borrar la línea `echo  URL:       %APP_URL%`, para que la clave no salga en pantalla.
6. Guardar y abrir `KIOSKO_LANZAR.bat`. El kiosko debe mostrar su estantería sin pedir inicio de sesión.
7. Pulsar «Ya la he copiado» en el panel y vaciar el portapapeles. La clave no se guarda en correos ni documentos: si se pierde, se genera otra.

Si no sale la estantería: repetir desde el paso 2 (la clave anterior queda anulada). Para volver atrás en un kiosko: pulsar
**Quitar clave** en su ficha; vuelve a entrar solo con su ID. Recomendado después: poner clave también al resto de kioskos, porque sus IDs están en scripts del
repositorio privado. En una tablet basta con abrir una vez la URL con `#clave=...`.
