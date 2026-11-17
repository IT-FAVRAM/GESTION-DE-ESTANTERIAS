# Carpetas y ramas del WMS (gestión de estanterías)

Actualizado el 17/11/2026. Explica dónde está cada versión de la app y para qué sirve.
Las tres carpetas comparten un único repositorio git: el de `C:\WMS`.

## Carpetas de trabajo

| Carpeta | Rama | Qué es | Estado |
|---|---|---|---|
| `C:\WMS` (esta) | `main` | Versión **en producción** (Firebase, `gestion-de-estanterias.web.app`). Aquí vive el historial git. | El código de la app es el publicado (9b0d605); encima solo hay commits de documentación. |
| `C:\WMS-rendimiento` | `mejora/rendimiento-seguridad` | **Próxima versión** de la app actual: más rápida (API en Europa, caché) y más segura (claves de kiosko, sin Calidad anónima). | 2 commits (74060a5, 9e414e7). Sin publicar. Orden de despliegue en `documentacion/RENDIMIENTO-Y-SEGURIDAD.md`, sección 7. |
| `C:\WMS-replica-local` | `replica-local-net` | **Réplica local en .NET**, sin Firebase: SQL Server, inicio de sesión de Windows y permisos por grupos de Directorio Activo. El código está en `nueva-app\`. | Compila y pasan 22 pruebas con datos en memoria. Nunca probada contra SQL Server real. Pendientes en `nueva-app\TRASPASO.md`. |

`C:\WMS-rendimiento` y `C:\WMS-replica-local` son *worktrees*: no tienen historial propio, lo guardan en
`C:\WMS\.git`. Si se borra o se mueve `C:\WMS`, dejan de funcionar (si se mueve, `git worktree repair`).

Hasta el 17/11/2026 el repositorio estuvo en `F:\01_ADMINISTRACIÓN\IA\PROYECTOS\COPIA-2026-11-16-disco-C\WMS`.
Se sacó de la unidad compartida y allí ya no queda nada del WMS.

## Ramas

| Rama | Para qué |
|---|---|
| `main` | Producción. El código solo cambia cuando se publica una versión nueva. |
| `mejora/rendimiento-seguridad` | Siguiente versión de la app actual. |
| `replica-local-net` | Réplica local en .NET (la que sigue adelante). |
| `archivo/replica-local-node` | Primer intento de réplica local (Node + SQLite, 26/10 a 05/11/2026). Superado por la regla de usar .NET; solo consulta. |
| `antiguo/consolidate-location-validation` | Trabajo de octubre sin fusionar, sobre el historial anterior a la limpieza del 13/10/2026. Ese historial contiene contraseñas antiguas en texto plano: no usar ni subir. |

GitHub (`IT-FAVRAM/GESTION-DE-ESTANTERIAS`) solo tiene `main`, y va por detrás de la local.

## Ficheros que están aquí pero no van a git

| Fichero o carpeta | Por qué |
|---|---|
| `serviceAccount.json` | Clave de la cuenta de servicio de Firebase. Secreta. |
| `USUARIOS_CONTRASENAS_ROLES.xlsx` | Contraseñas de usuarios. Secreto; su sitio es KeePass. |
| `aplicacion\.env.local` | Configuración local de la app. |
| `herramientas\servidor\migraciones\backup_*.json` | Copias de datos de producción de una migración. |
| `documentacion\videos\` | Vídeos corporativos (223 MB). |
| `node_modules\` | Librerías descargadas; se regeneran con `npm install`. |

## Cómo abrir cada versión

- App de producción en local: `C:\WMS\INICIAR.bat`.
- Próxima versión: trabajar en `C:\WMS-rendimiento`.
- Réplica .NET: `C:\WMS-replica-local\nueva-app\ABRIR_APP.bat`.
- Ver una rama archivada sin tocar nada: `git -C C:\WMS show archivo/replica-local-node:servidor-local/README.md`.

## Avisos

- `serviceAccount.json` y el Excel de contraseñas estuvieron en una unidad compartida hasta el 17/11/2026:
  conviene rotar la clave de la cuenta de servicio y cambiar esas contraseñas.
- Publicar en Firebase solo con permiso expreso de Dani.
