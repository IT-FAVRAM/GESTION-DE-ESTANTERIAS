# Inicio de sesión con Directorio Activo (API .NET)

Estado a 02/12/2026. La parte del servidor está hecha y probada con pruebas automáticas; no se ha probado
todavía en el servidor real ni con un navegador de la red.

## Qué hace hoy la API

- Usa el inicio de sesión integrado de Windows (Negotiate/Kerberos): la persona entra con su usuario de Windows,
  sin contraseña propia de la aplicación. Código: `servidor/Seguridad/Politicas.cs`.
- Todo exige estar identificado. Lo que no se permite expresamente, se deniega.
- Cada permiso de la aplicación se concede por pertenecer a un grupo del Directorio Activo.
  Quien no está en ningún grupo no tiene ningún permiso. Código: `servidor/Seguridad/GruposAd.cs`.
- El cliente pregunta a `GET /api/sesion` quién ha entrado y qué puede hacer, y solo muestra eso.
  El servidor vuelve a comprobar el permiso en cada operación; ocultar un botón no es seguridad.
- La cuenta que se guarda en el histórico es la de Windows de quien opera.

## Grupos que debe crear Informática

Los nombres están en `servidor/appsettings.json`, apartado `Grupos`. Se pueden cambiar ahí sin tocar código.

| Grupo | Permiso | Quién |
|---|---|---|
| `FAVRAM\WMS_Lectura` | Ver estanterías | Quien solo consulta |
| `FAVRAM\WMS_Kioskos` | Operar y kiosko | Cuentas de los puestos de nave |
| `FAVRAM\WMS_Jefes` | Operar | Jefes de sección |
| `FAVRAM\WMS_Carretilleros` | Carretillero (escaneo con pistola) | Carretilleros |
| `FAVRAM\WMS_Calidad` | Calidad y reprocesos | Calidad |
| `FAVRAM\WMS_Admin` | Administrar | Informática y responsables |

Privilegio 0: nadie recibe más de lo que su grupo dice. Quitar a alguien de un grupo le quita el permiso.

## Lo que falta (decisiones y trabajo)

1. **El cliente actual no puede usar esta API.** La aplicación de hoy está en Firebase Hosting (HTTPS en Internet) y
   el navegador no deja que una página HTTPS llame a una API interna sin cifrar ni a una IP privada. Solución
   prevista: que la propia API sirva la aplicación compilada desde el mismo equipo y dirección. Así no hay
   problemas de origen cruzado y el inicio de sesión de Windows funciona directo.
2. **Alojamiento.** Un equipo Windows unido al dominio (por ejemplo el 10.0.0.21), con HTTPS y un certificado de
   la empresa. Hay que registrar el nombre de servicio (SPN) para que Kerberos funcione; si no, Negotiate cae a NTLM,
   que funciona pero es más débil. Lo hace Informática.
3. **Inicio de sesión automático en los navegadores.** Los equipos de la red lo hacen solos si la dirección está
   en la zona de intranet local (directiva de grupo). Los puestos de nave con cuenta compartida usarán la cuenta del
   grupo `WMS_Kioskos`.
4. **Pruebas reales.** Con una cuenta de cada grupo y con una sin grupo (debe recibir denegado) antes de usarlo.
5. **El nombre del operario** no sale del inicio de sesión: sale de los fichajes de Solmicro (ver `escaneo-carretillero.md`).

## Riesgos

- Sin HTTPS, la identidad viaja sin cifrar el contenido de la petición. No se debe abrir sin certificado.
- Si el equipo no está en el dominio, Negotiate no puede validar a nadie y todo da 401. Es el comportamiento seguro.
- Los grupos se leen del token de Windows al iniciar sesión: un cambio de grupo se nota al cerrar y abrir sesión.
