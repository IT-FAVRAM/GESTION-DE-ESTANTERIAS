# Carpetas y ramas del WMS (gestión de estanterías)

Actualizado el 27/11/2026. Hay **una sola versión**: la de producción.

## Carpeta y rama

| Carpeta | Rama | Qué es |
|---|---|---|
| `C:\WMS` | `main` | App en producción (Firebase Hosting, `gestion-de-estanterias.web.app`). Aquí vive el historial git. |

GitHub (`IT-FAVRAM/GESTION-DE-ESTANTERIAS`) solo tiene `main`, y va por detrás de la local.

## Qué se borró el 27/11/2026

Se eliminaron las demás versiones para quedarse solo con producción:

| Borrado | Qué era | Copia de seguridad |
|---|---|---|
| `C:\WMS-rendimiento` (`mejora/rendimiento-seguridad`) | Próxima versión: API en Europa, caché, claves de kiosko. Nunca publicada. | `archivo-ramas\rendimiento-seguridad.bundle` |
| `C:\WMS-replica-local` (`replica-local-net`) | Réplica local en .NET con SQL Server y Directorio Activo. | `archivo-ramas\replica-local-net.bundle` |
| `archivo/replica-local-node`, `antiguo/consolidate-location-validation` | Intentos antiguos. El segundo tenía contraseñas antiguas en su historial. | Ninguna |

Los `.bundle` son ficheros de git (no se suben al repositorio). Para recuperar una rama:
`git fetch archivo-ramas\<fichero>.bundle <rama>:<rama>`. Necesitan el commit `9b0d605`, que está en `main`.

## Ficheros que están aquí pero no van a git

| Fichero o carpeta | Por qué |
|---|---|
| `serviceAccount.json` | Clave de la cuenta de servicio de Firebase. Secreta. |
| `USUARIOS_CONTRASENAS_ROLES.xlsx` | Contraseñas de usuarios. Secreto; su sitio es KeePass. |
| `aplicacion\.env.local` | Configuración local de la app. |
| `archivo-ramas\` | Copias de las ramas borradas. |
| `kiosko-data\`, `kiosko-local\` | Perfiles del navegador del kiosko (producción y local). |
| `herramientas\servidor\migraciones\backup_*.json` | Copias de datos de producción de una migración. |
| `documentacion\videos\` | Vídeos corporativos (224 MB). |
| `node_modules\` | Librerías descargadas; se regeneran con `npm install`. |

## Cómo abrir la app

- Producción en local (servidor de desarrollo): `INICIAR.bat`.
- Kiosko con el código local, sin tocar producción: `KIOSKO_VER_LOCAL.bat`.

## Avisos

- `serviceAccount.json` y el Excel de contraseñas estuvieron en una unidad compartida hasta el 17/11/2026:
  conviene rotar la clave de la cuenta de servicio y cambiar esas contraseñas.
- Publicar en Firebase solo con permiso expreso de Dani.
