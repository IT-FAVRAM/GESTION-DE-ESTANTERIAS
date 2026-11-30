---
titulo: WMS de estanterías en SQL Server, hojas de ruta y QR de estanterías (diseño)
fecha: 2026-11-30
estado: borrador para revisión de Dani
creado_por: Claude
---

<!-- Creado por Claude -->

# WMS de estanterías en SQL Server, hojas de ruta y QR de estanterías

## 1. Objetivo

Sacar el WMS de estanterías de Firebase y llevarlo a la base de datos de Solmicro (SQL Server, esquema `wms`),
con una cuenta SQL de mínimo privilegio, sin cambiar la forma de trabajar de los kioskos. Después, que el
carretillero ubique piezas **sin bajarse de la carretilla**: lee el código de barras de la hoja de ruta de la pieza
y el QR del hueco de la estantería.

**Éxito significa:**

- Lo que hoy está ubicado (orden de fabricación y artículo en cada hueco) está en SQL, cuadrado hueco a hueco con Firestore.
- Kioskos y carretilleros ubican, retiran, mueven y buscan contra SQL a través de la API .NET, con la misma interfaz.
- La API entra en SQL solo con `agente_wms`, que no puede leer ni escribir tablas de Solmicro.
- Cada hueco tiene su QR legible desde la carretilla y la hoja de ruta definitiva imprime el código `ARTÍCULO//OF`.
- Firebase se retira al final sin pérdida de datos y con vuelta atrás probada hasta ese momento.

## 2. Decisiones tomadas (30/11/2026)

| Tema | Decisión |
|---|---|
| Conexión | Se mantiene la interfaz actual (React). Se sirve desde la API .NET en el 10.0.0.21 y las llamadas a Firebase se cambian por llamadas a la API, por fases. |
| Datos actuales | Se migran desde Firestore con un script y se comprueban hueco a hueco antes del cambio. |
| Lector del carretillero | Tablet fija en la carretilla con la web de la app y pistola inalámbrica de largo alcance. |
| Hoja de ruta | Definitiva: **vertical con rojo** (`rptHojaRuta_Favram_WMS_vertical.rpt`). Las otras tres se archivan. |
| Base de datos | Juego de scripts del 27/11/2026: `C:\AgenteClaude\1 AGENTE SQL\cambios\2026-11-27_wms_estanterias\` (01 a 16 y 99). |
| Cuenta SQL | `agente_wms` en el rol `wms_api`: lee catálogo y vistas, lee y escribe `wms.Existencia`, solo añade en `wms.Movimiento`; sin acceso a `dbo`. |

Lo que Dani llamó «dos tablas como mínimo» corresponde a `wms.Ubicacion` (estanterías con sus huecos) y
`wms.Existencia` (OF y artículo ubicados en cada hueco). El resto de tablas del juego (secciones, bloques,
movimientos, operarios) dan soporte a esas dos.

## 3. Situación de partida (comprobada el 30/11/2026)

- `C:\WMS` (rama `main`, commit `b2efca4`): app en producción en Firebase. Sin ramas ni worktrees aparte.
- `C:\WMS\api-net\`: API .NET 10, compila y pasa 22 pruebas con datos en memoria. **No está en git** y nunca se ha probado contra SQL real.
  `appsettings.json` lleva grupos de AD inventados y una cadena con `Integrated Security`.
- Scripts SQL del 27/11: revisados, **sin ejecutar**. Crean 10 secciones, 19 estanterías, 32 bloques y 428 huecos.
- `C:\Users\facturas\Desktop\HOJA DE RUTA WMS\`: 4 variantes (`.rpt` y PDF de ejemplo) y la fuente Libre Barcode 128.
  Herramienta que las genera: `C:\AgenteClaude\2 HERRAMIENTAS\hoja-ruta-wms\` (C#, sin diseñador de Crystal).
- La app ya lee el formato `ARTÍCULO // OF` con la pistola (`aplicacion/lib/qrParser.ts`).
- En la raíz de `C:\WMS` hay `serviceAccount.json` y `USUARIOS_CONTRASENAS_ROLES.xlsx` (ignorados por git, pero en disco).

## 4. Arquitectura final

```
Kiosko (PC) / Tablet carretilla ──HTTPS red de planta──> API .NET (10.0.0.21)
        interfaz React servida por la API                  │  autenticación AD, permisos por grupo
        pistola: ARTÍCULO//OF y UB:<hueco>                 │  valida toda entrada
                                                           ▼
                                   SQL Server SRVSQL · SolmicroERP6_Favram · esquema wms
                                   cuenta agente_wms (rol wms_api) · ERP solo por wms.vArticulo y wms.vOrdenFabricacion
```

- **Cliente**: la interfaz actual. No toca datos: todo pasa por la API.
- **Servidor**: `api-net/servidor`. Única pieza que habla con SQL. Rellena operario y cuenta AD con el usuario autenticado, nunca con lo que mande el cliente.
- **Interruptor de origen de datos**: un solo módulo en la app (`aplicacion/lib/api/`) decide si cada operación va a Firebase o a la API. Permite pasar por partes y volver atrás sin desplegar otra versión.

## 5. Fases

### Fase 0. Limpieza inicial

Nada se borra ni se mueve sin enseñar antes a Dani la lista exacta y recibir su sí.

1. Guardar en git `api-net/` (sin `bin/`, `obj/` ni secretos) y `documentacion/arquitectura/WMS-paso-a-SQL-explicacion.docx`, con los cambios pendientes de `MAPA.md` y `CARPETAS-Y-RAMAS.md`.
2. Sacar de `C:\WMS` `serviceAccount.json` y `USUARIOS_CONTRASENAS_ROLES.xlsx` a un lugar protegido acordado con Dani; rotar la clave de la cuenta de servicio de Firebase (estuvo en una unidad compartida) y dar la ficha para KeePass.
3. Mover `documentacion/videos/` (unos 230 MB, no versionado) fuera del repositorio.
4. Mover `archivo-ramas/*.bundle` a la carpeta de copias de seguridad del proyecto, fuera de la raíz.
5. Quitar de `api-net/servidor/appsettings.json` los grupos de AD inventados y la cadena de ejemplo (pasan a la configuración local, fuera de git).
6. Borrar en `1 AGENTE SQL\cambios\` el borrador del 06/11/2026 (`tbMaestroAlmacenUbicacion`), sustituido por el juego del 27/11.
7. Actualizar `MAPA.md`, `README.md` y `documentacion/CARPETAS-Y-RAMAS.md`.

Lo que depende de Firebase (`bridge/`, `servidor/`, `base-de-datos/firestore.rules`, `.firebase`, `firebase.json`) **no se toca** hasta la fase 7.

### Fase 1. Base de datos en Pruebas

1. Dani crea el login `agente_wms` en SSMS y guarda la contraseña en KeePass.
2. Una persona ejecuta `01` a `16` en `SolmicroERP6_Favram_Pruebas`, un fichero cada vez, y las comprobaciones del `LEEME.md` (rol `public`, `guest`, otros esquemas, `SELECT` denegado sobre `tb*`).
3. Cargar los datos que faltan: `wms.Operario` y `wms.GrupoSeccion` (qué grupo de AD opera cada sección). Los grupos de AD los crea Informática.
4. Comprobar con `agente_ro` que hay 32 bloques y 428 huecos y que las vistas devuelven artículos y OF reales.

### Fase 2. API .NET contra Pruebas

1. Cadena de conexión con `agente_wms` fuera del código (secretos de usuario en desarrollo; variable de entorno protegida en el 10.0.0.21). Nunca en logs.
2. Probar `servidor/Sql/` contra Pruebas: tipos (`tinyint`/`bit`) y las tres transacciones de `CambiosInventario.cs` (ubicar, retirar y mover se guardan enteros o no se guardan).
3. Pruebas de integración contra Pruebas además de las 22 en memoria, incluidas las negativas (sin permiso, hueco ocupado, OF inexistente, código mal formado).
4. Revisión con `security-reviewer` y corrección de lo crítico.

### Fase 3. Conectar la interfaz

1. La API sirve la build de `aplicacion/` como ficheros estáticos, con CSP, comprobación de Host/Origin y límites de tamaño y frecuencia.
2. Publicar en el 10.0.0.21 por HTTPS. Abrir el puerto solo hacia la red de planta necesita el permiso de Dani; se documenta en el escritorio del 10.0.0.21 según la regla de la casa.
3. Inicio de sesión con Directorio Activo. Personas: su cuenta. Kioskos y tablets: cuenta de equipo dentro del grupo de AD de su sección.
4. Crear el interruptor de origen de datos y pasar a la API, en este orden: estanterías y huecos, ubicar, retirar, mover, buscar e histórico.
5. Se quedan en Firebase hasta una segunda tanda: recogidas, alertas urgentes, chat, OCR, conteo de piezas y avisos push. Esa tanda tendrá su propio diseño.
6. Probar en un kiosko de prueba contra Pruebas antes de tocar producción.

### Fase 4. Hojas de ruta

1. Mover `Desktop\HOJA DE RUTA WMS\` y `2 HERRAMIENTAS\hoja-ruta-wms\` a `C:\WMS\hojas-de-ruta\`:
   `definitiva\` (vertical con rojo y sus 3 PDF de ejemplo), `herramienta\` (C#), `fuente\` (Libre Barcode 128 y su licencia OFL),
   `descartadas.zip` (las otras tres variantes). Se actualizan las rutas en los README y en la memoria del agente.
2. El `.rpt` definitivo (6 MB) se versiona; el comprimido de descartadas, no.
3. Instalar la fuente en los PC que imprimen hojas de ruta (lo hace Informática o Dani, con guía paso a paso).
4. Imprimir una hoja real desde Solmicro Pruebas y leerla con la pistola: la app debe reconocer `ARTÍCULO//OF`.
5. Informática sube el informe al servidor de Solmicro desde Consola > Informes. El original de `C:\Client\Informes` no se toca.

### Fase 5. QR de estanterías

1. Contenido del QR: `UB:<ESTANTERÍA>/<CÓDIGO>` (por ejemplo `UB:PRE/001` o `UB:PRE/URG MEC-PRE 001`), tal como están en `wms.Estanteria` y `wms.Ubicacion`.
   El código del hueco solo es único dentro de su estantería, por eso va la estantería delante; no se usa el `Id` porque cambia entre Pruebas y producción.
   El prefijo evita que se confunda con el código de una pieza.
2. Generador en .NET dentro de `C:\WMS\herramientas\`: lee los huecos por la API o por `agente_ro` y saca un PDF para imprimir,
   con el QR grande, el código en texto y el color de la sección. Necesita la librería QRCoder (versión fijada), que se añade solo con el permiso de Dani.
3. Ajustar el lector de la app: `qrParser.ts` reconoce `UB:` y la pantalla del carretillero queda en «escanear pieza, escanear hueco, confirmar».
   Si se escanea el hueco primero, se acepta igual. Hueco ocupado o de otra sección: aviso claro y no se ubica.
4. Piloto en una estantería: tamaño de etiqueta, altura y distancia de lectura con la pistola elegida. Con el resultado se imprimen las 428 en material resistente.
5. Guía de colocación de etiquetas por estantería y prueba de lectura de cada una al colocarla.

### Fase 6. Migración y arranque en producción

1. Script de solo lectura sobre Firestore que saca un CSV de lo ubicado (hueco, artículo, OF, cantidad, operario, fecha). Necesita el permiso de Dani para leer producción.
2. Revisar el CSV: huecos que no existen en `wms.Ubicacion`, OF con formato raro, duplicados.
3. Una persona ejecuta `01` a `16` en `SolmicroERP6_Favram` y después la carga del CSV (script `.sql` de inserción revisado). El agente nunca escribe en producción.
4. Comprobar hueco a hueco SQL contra Firestore (conteo y contenido) con un programa independiente.
5. Cambio en un momento sin producción: Firebase en solo lectura, última carga de diferencias, interruptor a la API.
6. Vuelta atrás: interruptor a Firebase. Lo ubicado en SQL desde el cambio se lleva a Firestore con un script preparado de antemano.

### Fase 7. Estabilización y retirada de Firebase

1. Unas semanas con todo en SQL y Firebase en solo lectura.
2. Con el sí de Dani: apagar Functions y Hosting, parar el servicio `bridge/`, borrar la clave de la cuenta de servicio y actualizar KeePass.
3. Limpieza final del repositorio de lo que solo servía a Firebase y actualización de la documentación.
4. Entrada en mantenimiento periódico: rendimiento, seguridad, dependencias, copias de seguridad y registro de cambios.

**Orden:** 0 → 1 → 2 → 3 → 6 → 7. Las fases 4 y 5 pueden ir en paralelo a la 2 y la 3. El ajuste del lector de la fase 5 necesita la fase 3 terminada.

## 6. Errores y casos límite

- **Sin conexión a la API**: la app avisa y no ubica. El modo sin conexión actual de Firebase no se lleva a la API en esta fase.
- **Un hueco admite varias piezas.** Lo que no se admite es ubicar un artículo y OF que ya está en otro hueco: la API lo rechaza diciendo dónde está (salvo texto libre y subcontratación, sin OF).
- **Dos personas retiran o mueven la misma pieza a la vez**: la primera se guarda; la segunda recibe «El artículo ya no está en ese hueco» y no deja histórico.
- **OF o artículo que no existe en el ERP**: se rechaza usando las vistas `wms.vOrdenFabricacion` y `wms.vArticulo`.
- **Códigos del ERP con espacio final o minúsculas**: se comparan con `TrimEnd` y sin distinguir mayúsculas (error ya registrado en la memoria).
- **QR dañado o ilegible**: el hueco se puede elegir a mano en la tablet.
- **Errores de la API**: mensaje útil para el usuario, sin detalles internos; el detalle va al log sin datos sensibles.

## 7. Seguridad

- `agente_wms`: mínimo privilegio, `DENY` sobre `dbo` y los demás esquemas, login sin roles de servidor. Contraseña solo en KeePass y en la variable protegida del servidor.
- La API solo en la red de planta, con HTTPS, autenticación AD, permisos comprobados en el servidor, consultas parametrizadas, CSP y límites de frecuencia.
- Ningún secreto ni dato real en git. La migración trabaja sobre copias locales que se borran al terminar.
- Todo lo que toque producción (scripts SQL, puerto, informe de Solmicro, apagar Firebase) lo confirma Dani cada vez y lo ejecuta una persona.

## 8. Pruebas

- API: las 22 pruebas en memoria, más pruebas de integración contra Pruebas y casos negativos de seguridad.
- Interfaz: recorrido completo en un kiosko y en una tablet de prueba contra Pruebas, sin entrada simulada sobre el PC en uso.
- Hoja de ruta: hoja impresa y leída con la pistola.
- QR: piloto de lectura desde la carretilla a la altura real de cada nivel.
- Migración: comparación independiente hueco a hueco antes y después del cambio.

## 9. Pendiente de datos o de decisión de Dani

- Operarios y grupos de AD por sección (los crea Informática).
- Modelo y número de tablets y pistolas de largo alcance (compra).
- Puerto y certificado HTTPS en el 10.0.0.21.
- Fecha del cambio a producción.
- Diseño de la segunda tanda (recogidas, alertas, chat, OCR, avisos).
