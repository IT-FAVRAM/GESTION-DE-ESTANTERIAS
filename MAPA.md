# MAPA del repositorio — dónde está cada cosa

Mapa corto para ir directo al sitio correcto sin buscar. Se carga desde `CLAUDE.md`.
Para preguntas concretas (qué hace tal función, qué permisos tiene tal rol) usa
`.claude/project/CLAUDE_GUIDE.md`, que es el índice detallado con líneas.
Si una ruta de este mapa no existe, búscala, corrige la línea y dilo.

## 1. Raíz

| Qué buscas | Dónde |
|---|---|
| Instrucciones para Claude | `CLAUDE.md` (definición, reglas inamovibles, comandos) y este `MAPA.md` |
| Explicación para personas | `README.md` |
| Carpetas, ramas y copias de seguridad de lo borrado | `documentacion/CARPETAS-Y-RAMAS.md` |
| Lanzadores de kiosko (NO mover ni renombrar) | `KIOSKO_AUTO_INICIO.bat`, `KIOSKO_CONFIGURAR.bat`, `KIOSKO_LANZAR.bat`, `KIOSKO_DETENER.bat` |
| Arranque local y prueba con el ERP | `INICIAR.bat`, `INICIAR_PRUEBA_ERP.bat` |
| Ver el kiosko con el código local (no producción) | `KIOSKO_VER_LOCAL.bat` |
| API .NET nueva (sustituirá a Firebase poco a poco), con sus pruebas y SQL | `api-net/` (ver su `README.md`) |
| Configuración de Firebase (hosting, functions, reglas) | `firebase.json`, `.firebaserc` |
| Reglas de Claude, skills y memoria del agente | `.claude/` |
| Hook de pre-commit (husky) | `.husky/pre-commit` |
| Servidores MCP | `.mcp.json` |

## 2. Aplicación (`aplicacion/`) — frontend Vite + React 19 + TypeScript

Entrada: `index.tsx` → `AppV3.tsx`. Pruebas: `*.test.ts(x)` junto al código.

| Qué buscas | Dónde |
|---|---|
| Pantallas del kiosko (estanterías, retirar, mover, recogida) | `components/kiosk/` (`KioskView.tsx`, `ShelfGrid.tsx`, `RetirarCellModal.tsx`…) |
| Vista del carretillero (carros, cola de recogida) | `components/carretillero/` |
| Vista de Calidad y reprocesos | `components/app/CalidadView.tsx`, `components/app/CalidadReprocesosSection.tsx`, `components/kiosk/Reprocesos*.tsx` |
| Vistas de jefe de sección, recepciones, solo visual, alertas urgentes | `components/app/` |
| Panel de administración (usuarios, dispositivos, informes, exportación) | `components/admin/` |
| Chapero | `components/chapero/` |
| Modo operativo (barra de acciones, KPIs, sidebar) | `components/operative/` |
| Login (usuario por ID o por email) | `components/auth/` (`UnifiedLogin.tsx`, `CarretilleroLogin.tsx`) |
| Componentes compartidos (escáneres, modales de confirmación, cabecera) | `components/common/` |
| Iconos | `components/icons/` |
| Hooks de datos y estado (sesión, estanterías, kiosko, cola, alertas) | `hooks/` (`useAuth.ts`, `useShelf.ts`, `useOperativeShelf.ts`, `useKiosk.ts`, `usePickupQueue.ts`…) |
| Permisos por rol (qué puede hacer cada uno) | `domain/auth/authCapabilities.ts` · tipos de sesión `domain/auth/authTypes.ts` · almacenamiento `domain/auth/authStorage.ts` |
| Reglas de reprocesos | `domain/reprocesos/reprocesosVisibility.ts` |
| Roles (KIOSK_ROLES y AUTH_ROLES) | `lib/schema/roles.ts` |
| Colecciones de Firestore (nombres) | `lib/schema/collections.ts` |
| Tipos de estanterías y ubicaciones | `lib/schema/shelves.ts`, `lib/schema/locations.ts` |
| Llamadas a las Cloud Functions | `lib/api/` (`inventoryApi.ts` → `shelfOperate` / `inventoryOperate`, `pickupQueueApi.ts`, `ocrApi.ts`, `adminApi.ts`…) |
| Conexión con Firebase | `lib/firebase/index.ts` |
| Modo sin conexión (cola, sincronización, conflictos) | `lib/offline/` (guía de uso: `USAGE_EXAMPLES.md`) |
| Actualizaciones optimistas | `lib/optimistic/` |
| Lector QR (formato de etiqueta) | `lib/qrParser.ts` |
| Contigüidad de posiciones | `lib/contiguityValidator.ts` |
| Pantalla de datos de OF del ERP | `components/erp/`, `lib/erp/` |
| Estilos | `index.css`, `tailwind.config.ts` |

## 3. Servidor (`servidor/`) — Cloud Functions Node 22 + TypeScript

Código en `src/`; se compila a `lib/` (solo `lib/index.js` está en git). Lista de funciones
exportadas en `src/index.ts`.

| Qué buscas | Dónde |
|---|---|
| Ubicar, retirar, mover, reubicar (estanterías, inventario) | `src/inventory.ts` (`inventoryOperate`, `shelfOperate`, `cartOperate`, `updateReproceso`) |
| Permisos del servidor | `src/authz.ts` |
| Recogidas y avisos al carretillero | `src/notifications.ts` (`pickupQueueOperate`, `notifyCarretilleroRequest`…) |
| Notificaciones push | `src/push.ts` · `src/notifications.ts` |
| Alertas urgentes | `src/urgentAlerts.ts`, `src/urgency.ts` |
| Chat y conversaciones | `src/chat.ts`, `src/conversations.ts` |
| Administración de usuarios y dispositivos | `src/admin.ts` (`adminOperate`, `setupUser`, `deviceHeartbeat`…) |
| Informes (tiempos de entrega, push) | `src/reports.ts` |
| OCR de imágenes | `src/ocr.ts` (`ocrImage`) |
| Conteo de piezas | `src/pieceCounter.ts` |
| Chapero | `src/chapero.ts` |
| Carros | `src/carts.ts` |
| Pedidos de entrada y suministros | `src/inboundOrders.ts`, `src/supplies.ts` |
| Producción | `src/production.ts` |
| Fotos de ubicaciones | `src/photos.ts` |
| Normalización de OF | `src/ofNormalize.ts` |
| Inicialización de Firebase Admin y credenciales | `src/firebaseAdmin.ts` (busca `serviceAccount.json`) |
| Migraciones de datos | `src/migrations/` |
| Scripts de mantenimiento (kioskos, usuarios, reparaciones) | `src/scripts/` (se compilan con el servidor) · scripts sueltos en `scripts/` |
| Tests de reglas y contratos (`.cjs`) | `tests/` |

## 4. Base de datos (`base-de-datos/`)

| Qué buscas | Dónde |
|---|---|
| Reglas de acceso de Firestore | `firestore.rules` |
| Índices de Firestore | `firestore.indexes.json` |
| Reglas de Storage | `storage.rules` |
| Usuarios para importar | `users_import.json` (NO se versiona) |

## 5. Bridge ERP (`bridge/`)

Servicio de Windows que conecta Firestore con la API del ERP (`10.0.0.19:8000`, solo red local).
Su ruta está fijada en el servicio «ERP Bridge WMS»: NO mover.

| Qué buscas | Dónde |
|---|---|
| Código del servicio | `index.js` |
| Instalar el servicio | `install-service.js` |
| Comprobar el equipo | `comprobar-equipo.ps1` |
| Prueba de búsqueda en el ERP | `test-lookup.js` |
| Cómo actualizar el PC del bridge | `documentacion/guias/ACTUALIZAR_KIOSKOS_Y_BRIDGE.md` |

## 6. Herramientas (`herramientas/`)

| Qué buscas | Dónde |
|---|---|
| Scripts de kioskos y migraciones del servidor | `servidor/kioscos/`, `servidor/migraciones/`, `servidor/utilidades/` |
| Scripts generales (Excel, Word, auditorías) | `scripts/` |
| Copias de seguridad antiguas | `backups/` |
| Capturas de pruebas del navegador (generadas, ignoradas por git) | `capturas-mcp/` |
| Preparar un PC nuevo | `scripts/setup-nuevo-pc.ps1` o `setup-nuevo-pc.bat` |

## 7. Documentación (`documentacion/`)

Índice completo en `documentacion/README.md`.

| Qué buscas | Dónde |
|---|---|
| Qué hace la app, para el usuario | `funcional/` (`kiosco.md`, `roles.md`, `carros.md`, `formato.md`, `finalizacion-articulo.md`) |
| Manuales y guías (kiosko, móvil, sin conexión) | `guias/` |
| Contrato técnico de sesión y roles | `arquitectura/auth-v3.md` · Calidad: `arquitectura/calidad-v3.md` |
| Planes y sesiones pasadas (histórico) | `planes/` · `sesiones/` |

## 8. Notas para Claude (`.claude/project/`)

| Qué buscas | Dónde |
|---|---|
| Índice pregunta → archivo | `CLAUDE_GUIDE.md` |
| Arquitectura, colecciones, flujos | `ARCHITECTURE.md`, `FIRESTORE_SCHEMA.md` |
| Roles y permisos | `ROLES.md` |
| Qué puede romper qué | `RULES.md` |
| Errores frecuentes | `DEBUGGING_GUIDE.md` |
| Antes de publicar | `DEPLOY_CHECKLIST.md` |

## 9. Dónde empezar según la tarea

| Tarea | Empieza por |
|---|---|
| Cambiar una pantalla del kiosko | `aplicacion/components/kiosk/` |
| Cambiar permisos de un rol | `aplicacion/domain/auth/authCapabilities.ts` + `servidor/src/authz.ts` |
| Cambiar qué hace Ubicar/Retirar/Mover | `servidor/src/inventory.ts` + `aplicacion/lib/api/inventoryApi.ts` |
| Cambiar reglas de la base de datos | `base-de-datos/firestore.rules` (y tests `servidor/tests/rules_*.cjs`) |
| Cambiar el servicio del ERP | `bridge/index.js` (cuidado: ruta fija del servicio) |
| Cambiar un kiosko | `KIOSKO_CONFIGURAR.bat` y `documentacion/guias/KIOSK_SETUP_GUIDE.md` |
| Añadir una colección nueva | `.claude/project/FIRESTORE_SCHEMA.md` y `aplicacion/lib/schema/collections.ts` |

## 10. Antes de tocar

- Nada se despliega en Firebase sin permiso expreso de Dani para ese despliegue (ver `CLAUDE.md`).
- `bridge/` y `KIOSKO_*.bat` no se mueven ni renombran.
- Ningún secreto en git: `serviceAccount.json`, `.env.keys.json`, `.env.local` y tokens quedan fuera.
- Al mover un fichero, buscar todas las referencias (`.bat`, `firebase.json`, README, documentación).
