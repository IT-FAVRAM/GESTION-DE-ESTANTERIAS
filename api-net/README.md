# API .NET del WMS (nueva)

Servidor en .NET 10 que sustituirá poco a poco a Firebase (Functions y Firestore). La app actual
(`../aplicacion`, en Firebase Hosting) sigue siendo la que usa producción; esto se construye al lado.

Recuperado el 27/11/2026 de la antigua réplica local (rama `replica-local-net`, copia en
`../archivo-ramas/`). Sin el cliente Blazor: la interfaz seguirá siendo la actual hasta decidir otra cosa.

| Carpeta | Qué es |
|---|---|
| `compartido/` | Datos que se intercambian, permisos y lector de etiquetas |
| `servidor/` | API. `Datos/` son los contratos; `Memoria/` y `Sql/` son las dos formas de cumplirlos |
| `servidor/Fabrica/` | `fabrica.json`: estanterías, bloques y huecos (460). Única fuente del dibujo |
| `pruebas/` | 26 pruebas: reglas (permisos, ubicar, retirar, mover, etiquetas) y la base SQLite |

## Base de datos: SQLite (decisión del 01/12/2026)

Un fichero, `servidor/datos/wms.db`, en el mismo equipo que la API (10.0.0.21). No hay que instalar nada:
la API crea las tablas al arrancar (`Sql/Esquema.sql`, solo añade lo que falta) y copia los huecos de
`fabrica.json` (un hueco nuevo entra con su tipo; en uno existente solo se actualiza el dibujo).

- Tablas: `Ubicacion`, `Stock`, `Movimiento` (solo se añade: disparadores impiden cambiarlo o borrarlo),
  `Permiso`, `Operario`, y las de avisos `Recogida`, `Alerta`, `Suministro`.
- Modo WAL: varios kioskos leen mientras uno escribe. Cada cambio va en una transacción.
- El fichero **nunca** en una carpeta de red (la API se niega a arrancar con una ruta `\\`).
- Copia de seguridad: con la API en marcha, solo con `VACUUM INTO 'copia.db'`; copiar el fichero en uso
  con WAL puede dar una copia vacía o incompleta. Con la API parada basta copiar `wms.db`.
- `*.db` está en `.gitignore`: los datos reales no van al repositorio.
- Permisos en el 10.0.0.21: la carpeta `datos\` solo para la cuenta del servicio y Administradores, sin Usuarios:
  `icacls "<carpeta de la API>\datos" /inheritance:r /grant:r "<cuenta del servicio>:(OI)(CI)M" "Administradores:(OI)(CI)F"`.
- Si la API no arranca: `fabrica.json` sin huecos o la base en una unidad de red. Un hueco que sale del catálogo
  se desactiva solo si está vacío; con stock sigue activo y queda un aviso en el registro.
- Pendiente de la revisión de seguridad (bajo): coste en `REAL` (pasar a céntimos), versión del esquema con
  `PRAGMA user_version` para cambios futuros, y comprobar el hueco de origen en mover/retirar (si alguien lo mueve a la vez).
- Los scripts de SQL Server de `C:\AgenteClaude\1 AGENTE SQL\cambios\2026-11-30_wms_estanterias\` quedan sin uso,
  salvo `04_lectura_erp_EN_SRVSQL.sql` si la API pasa a leer el ERP directamente.

## Cómo probar

```powershell
dotnet test WmsApi.slnx
```

Estado (01/12/2026): pasan las 26 pruebas; el servidor arranca contra un fichero SQLite real y carga los 460 huecos.

## Pendiente

- Inicio de sesión: la app de Firebase Hosting no puede usar Directorio Activo directamente contra una API interna.
- Datos que faltan: grupos de AD reales en `appsettings.json` (los actuales son inventados), operarios y `Permiso`.
- Dirección del ERP (`Erp:Url`) heredada del antiguo `bridge/`: sin probar.
- Migración de lo que hay hoy en Firestore: requiere permiso expreso de Dani.
- Copia de seguridad nocturna de `wms.db` en el 10.0.0.21.
