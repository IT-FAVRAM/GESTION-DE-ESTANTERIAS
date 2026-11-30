# API .NET del WMS (nueva)

Servidor en .NET 10 que sustituirá poco a poco a Firebase (Functions y Firestore). La app actual
(`../aplicacion`, en Firebase Hosting) sigue siendo la que usa producción; esto se construye al lado.

Recuperado el 27/11/2026 de la antigua réplica local (rama `replica-local-net`, copia en
`../archivo-ramas/`). Sin el cliente Blazor: la interfaz seguirá siendo la actual hasta decidir otra cosa.

| Carpeta | Qué es |
|---|---|
| `compartido/` | Datos que se intercambian, permisos y lector de etiquetas |
| `servidor/` | API. `Datos/` son los contratos; `Memoria/` y `Sql/` son las dos formas de cumplirlos |
| `pruebas/` | 22 pruebas de las reglas (permisos, ubicar, retirar, mover, etiquetas) |

La base de datos **no está aquí**: los scripts definitivos (16 más rollback) están en
`C:\AgenteClaude\1 AGENTE SQL\cambios\2026-11-27_wms_estanterias\` y los ejecuta una persona en SSMS.

## Cómo probar

```powershell
dotnet test WmsApi.slnx
```

Estado: compila y pasan las 22 pruebas con datos en memoria (`Datos:Origen = Memoria`, solo desarrollo).
`servidor/Sql/` nunca se ha ejecutado contra un SQL Server real.

## Pendiente

- Ejecutar los scripts SQL en Pruebas y probar `servidor/Sql/` contra esa base (vigilar `tinyint`/`bit` y las
  tres transacciones de `CambiosInventario.cs`). La API entrará con la cuenta SQL `agente_wms`
  (cadena de conexión fuera del código), no con Integrated Security.
- Inicio de sesión: la app de Firebase Hosting no puede usar Directorio Activo directamente contra una API interna.
- Datos que faltan: grupos de AD reales en `appsettings.json` (los actuales son inventados), operarios y
  `wms.GrupoSeccion`.
- Dirección del ERP (`Erp:Url`) heredada del antiguo `bridge/`: sin probar. Con las vistas `wms.vArticulo` y
  `wms.vOrdenFabricacion` puede dejar de hacer falta.
- Migración de lo que hay hoy en Firestore: requiere permiso expreso de Dani.
