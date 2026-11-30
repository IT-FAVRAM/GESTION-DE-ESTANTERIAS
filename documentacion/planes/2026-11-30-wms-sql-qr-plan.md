---
titulo: Plan de implementación — WMS en SQL Server, hojas de ruta y QR de estanterías
fecha: 2026-11-30
estado: borrador para revisión de Dani
creado_por: Claude
---

<!-- Creado por Claude -->

# WMS en SQL Server, hojas de ruta y QR de estanterías — Plan de implementación

> **Para quien lo ejecute (persona o agente):** usar `subagent-driven-development` (recomendado) o `executing-plans`, tarea a tarea.
> Los pasos van con casillas (`- [ ]`) para marcar el avance. Las tareas marcadas **[PERSONA]** las hace Dani o Informática: el agente
> prepara el material y comprueba el resultado, pero no las ejecuta.

**Objetivo:** pasar el WMS de estanterías de Firebase al esquema `wms` de SolmicroERP6, con la misma interfaz, y permitir que el carretillero
ubique desde la carretilla leyendo la hoja de ruta de la pieza y el QR del hueco.

**Arquitectura:** la interfaz React actual se sirve desde la API .NET (`C:\WMS\api-net`) en el 10.0.0.21. Un interruptor en el cliente decide,
por operación, si se habla con Firebase o con la API, para pasar por partes y poder volver atrás. La API es la única que entra en SQL, con
`agente_wms` (rol `wms_api`), y lee el ERP solo por `wms.vArticulo` y `wms.vOrdenFabricacion`.

**Tecnología:** .NET 10, ASP.NET Core Minimal API, Dapper 2.1.89, Microsoft.Data.SqlClient 7.1.1, autenticación Negotiate (AD), xUnit 2.9.3;
cliente Vite + React 19 + TypeScript (existente); SQL Server 2022 (`SRVSQL`); Crystal Reports 13 (hoja de ruta); QRCoder (nuevo, con permiso).

**Especificación:** `C:\WMS\documentacion\planes\2026-11-30-wms-sql-qr-diseno.md` (leerla antes de empezar).

## Restricciones globales

- Nada se despliega, publica, sube ni se borra sin el sí expreso de Dani en esa ocasión. Producción de SQL: el agente nunca ejecuta; prepara `.sql` que ejecuta una persona, primero en `SolmicroERP6_Favram_Pruebas`.
- El agente solo lee SQL con `agente_ro` mediante `C:\AgenteClaude\1 AGENTE SQL\tools\Invoke-Sql.ps1`. Nunca DDL/DML.
- Sin secretos en código, git, logs ni documentos. Cadena de conexión de la API: variable de entorno `ConnectionStrings__Wms`. Contraseñas: a KeePass (dar ficha, nunca la contraseña).
- Ficheros de código de 50 líneas como máximo siempre que sea evitable; una responsabilidad por fichero.
- Código nuevo de herramientas y servidor en C#. El cliente React existente se mantiene (decisión del 30/11/2026); no se crea React nuevo fuera de `aplicacion/`.
- Sin emojis en interfaz, documentos, mensajes ni commits. Commits `tipo: descripción` con `Co-Authored-By` del agente. Antes de cada commit, revisar el diff; nunca `git add -A`.
- Servidor solo en la red de planta con HTTPS y autenticación AD; abrir el puerto en el 10.0.0.21 requiere permiso de Dani.
- `bridge/`, `KIOSKO_*.bat` y todo lo de Firebase no se mueven ni se borran hasta la Tarea 27.
- Códigos del ERP: comparar con `TrimEnd` y sin distinguir mayúsculas.
- Formato de QR de hueco: `UB:<ESTANTERÍA>/<CÓDIGO>` (ejemplos: `UB:PRE/001`, `UB:PRE/URG MEC-PRE 001`).
- Hoja de ruta definitiva: `rptHojaRuta_Favram_WMS_vertical.rpt` (vertical con rojo).

## Puntos a vigilar en la revisión

1. **El mismo artículo y OF se ubica dos veces** (en otro hueco o en el mismo): la API lo rechaza diciendo dónde está; texto libre y subcontratación (OF vacía) sí se repiten. Prueba en la Tarea 9.
2. **Dos personas retiran o mueven la misma pieza a la vez**: la segunda recibe «El artículo ya no está en ese hueco» y no queda una línea de histórico vacía. Prueba en la Tarea 8.
3. **QR leído donde se espera una pieza, o pieza donde se espera hueco**: la app dice qué ha leído y qué esperaba, sin guardar nada. Prueba en la Tarea 18.
4. **Hueco desactivado (`Activa = 0`) o de otra estantería**: no se puede ubicar ni mover a él. Prueba en la Tarea 9.
5. **Códigos con espacios o minúsculas** (`" cl347 "`, `"PRE/001 "`, `"ub:pre/001"`): se limpian y se encuentran igual. Pruebas en las Tareas 9 y 18.

---

## Fase 0. Limpieza inicial

### Tarea 1: Lista de limpieza y visto bueno de Dani

**Ficheros:**
- Crear: `C:\WMS\documentacion\planes\2026-11-30-limpieza-inicial.md`

- [ ] **Paso 1:** escribir la lista con ruta, tamaño, qué es, destino y motivo de cada elemento: `serviceAccount.json`, `USUARIOS_CONTRASENAS_ROLES.xlsx`, `documentacion/videos/`, `archivo-ramas/*.bundle`, grupos inventados y cadena de ejemplo en `api-net/servidor/appsettings.json`, borrador del 06/11 en `C:\AgenteClaude\1 AGENTE SQL\cambios\` (buscar `tbMaestroAlmacenUbicacion` con Grep y listar los ficheros que salgan).
- [ ] **Paso 2:** enseñar la lista a Dani y anotar en el mismo fichero su decisión y el destino de los dos ficheros con secretos.
- Resultado esperado: fichero con la decisión de Dani por cada línea. Sin ella no se pasa a la Tarea 3.

### Tarea 2: Guardar en git lo pendiente

**Ficheros:**
- Modificar: `C:\WMS\.gitignore` (añadir `api-net/**/bin/`, `api-net/**/obj/` si faltan)
- Añadir: `api-net/`, `documentacion/arquitectura/WMS-paso-a-SQL-explicacion.docx`, `MAPA.md`, `documentacion/CARPETAS-Y-RAMAS.md`, los dos documentos de `documentacion/planes/` de hoy

- [ ] **Paso 1:** `dotnet test C:\WMS\api-net\WmsApi.slnx` → esperado: 22 pruebas superadas.
- [ ] **Paso 2:** `git -C C:\WMS status --short` y `git -C C:\WMS diff --cached --stat` → comprobar que no entra ningún `bin/`, `obj/`, `.env*`, `serviceAccount.json` ni `.xlsx`.
- [ ] **Paso 3:** commit `chore: api .NET y planes del paso a SQL en el repositorio` (con permiso de Dani para el commit).

### Tarea 3: Secretos fuera del repositorio y clave de Firebase rotada **[PERSONA + agente]**

- [ ] **Paso 1 (agente):** mover `serviceAccount.json` y `USUARIOS_CONTRASENAS_ROLES.xlsx` al destino decidido en la Tarea 1 (sin leer su contenido) y comprobar con `Test-Path` que ya no están en `C:\WMS`.
- [ ] **Paso 2 (agente):** buscar con Grep en `C:\WMS` quién lee `serviceAccount.json` (p. ej. `servidor/src/firebaseAdmin.ts`, `herramientas/`) y documentar en `documentacion/CARPETAS-Y-RAMAS.md` la nueva ruta.
- [ ] **Paso 3 (Dani):** en la consola de Google Cloud, crear una clave nueva para la cuenta de servicio, guardarla en el destino nuevo y borrar la antigua.
- [ ] **Paso 4 (agente):** dar la ficha de KeePass (título, usuario de la cuenta de servicio, URL de la consola, grupo, notas) sin la clave.

### Tarea 4: Mover sobrantes y ordenar documentación

**Ficheros:**
- Modificar: `api-net/servidor/appsettings.json` (quitar `Grupos` y `ConnectionStrings`; quedan `Logging`, `AllowedHosts`, `Datos`, `Erp`)
- Crear: `api-net/servidor/appsettings.Production.json.ejemplo` (estructura de `Grupos` con nombres `FAVRAM\\...` de muestra marcados como ejemplo)
- Modificar: `.gitignore` (`api-net/servidor/appsettings.Production.json`)
- Modificar: `MAPA.md`, `README.md`, `api-net/README.md`, `documentacion/CARPETAS-Y-RAMAS.md`

- [ ] **Paso 1:** mover `documentacion/videos/` y `archivo-ramas/` a los destinos de la Tarea 1; comprobar con `Get-ChildItem` que llegaron completos (mismo número de ficheros y bytes).
- [ ] **Paso 2:** borrar el borrador del 06/11 en `1 AGENTE SQL\cambios\` (solo lo listado en la Tarea 1).
- [ ] **Paso 3:** editar `appsettings.json` y crear el ejemplo; `dotnet test` → 22 superadas (las pruebas cargan grupos en memoria).
- [ ] **Paso 4:** actualizar los cuatro documentos con las rutas nuevas.
- [ ] **Paso 5:** commit `chore: limpieza inicial del WMS antes del paso a SQL`.

---

## Fase 1. Base de datos en Pruebas

### Tarea 5: Script de operarios y grupos por sección

**Ficheros:**
- Crear: `C:\AgenteClaude\1 AGENTE SQL\cambios\2026-11-27_wms_estanterias\17_operarios_y_grupos.sql`
- Crear: `C:\AgenteClaude\1 AGENTE SQL\cambios\2026-11-27_wms_estanterias\consultas\operarios_activos.sql`
- Modificar: `LEEME.md` de esa carpeta (añadir el `17` a la tabla y al orden)

- [ ] **Paso 1:** buscar en `1 AGENTE SQL\docs\tablas\` la tabla de operarios del ERP y escribir `operarios_activos.sql` (solo número y nombre de operarios en activo, `READ UNCOMMITTED`, `TOP`). Nunca DNI, NSS ni otros datos personales.
- [ ] **Paso 2:** ejecutarla con `Invoke-Sql.ps1` y comprobar el número de filas.
- [ ] **Paso 3:** generar `17_operarios_y_grupos.sql`: comprueba que existe el esquema `wms`; `MERGE` en `wms.Operario (Numero, Nombre)`; `INSERT` en `wms.GrupoSeccion` con los grupos que dé Informática (si aún no los hay, el bloque queda comentado con la lista de secciones de `09_datos_iniciales.sql`). Rollback de este fichero: añadir su `DELETE` al principio de `99_rollback.sql`.
- [ ] **Paso 4:** pedir a Dani los grupos de AD por sección (los crea Informática) y completar el fichero.

### Tarea 6: Ejecución en Pruebas **[PERSONA]**

- [ ] **Paso 1 (Dani):** crear el login `agente_wms` en SSMS (contraseña escrita por Dani) y guardarla en KeePass. El agente da la ficha: título «SQL agente_wms (WMS)», usuario `agente_wms`, URL `SRVSQL`, grupo de bases de datos, notas «API del WMS; rol wms_api; solo esquema wms».
- [ ] **Paso 2 (persona):** en SSMS, con `SolmicroERP6_Favram_Pruebas` elegida en el selector, ejecutar `01` a `17` uno a uno.
- [ ] **Paso 3 (persona):** ejecutar las comprobaciones de la sección «Comprobaciones antes de producción» del `LEEME.md` y apuntar el resultado.

### Tarea 7: Comprobación independiente de Pruebas (agente)

**Ficheros:**
- Crear: `...\2026-11-27_wms_estanterias\consultas\comprobar_wms.sql`

- [ ] **Paso 1:** escribir la consulta con las cuentas esperadas: 10 secciones, 19 estanterías, 32 bloques, 428 huecos; `wms.vArticulo` y `wms.vOrdenFabricacion` devuelven filas; ningún `Codigo` de hueco duplicado dentro de su estantería.
- [ ] **Paso 2:** ejecutarla con `agente_ro` sobre Pruebas. Esperado: todas las cuentas iguales a las de arriba.
- [ ] **Paso 3:** comprobar los permisos de `agente_wms` consultando `sys.database_permissions` por `wms_api` (lectura de metadatos con `agente_ro`): `SELECT` en catálogo, `SELECT/INSERT/UPDATE/DELETE` en `wms.Existencia`, `SELECT/INSERT` en `wms.Movimiento`, `DENY` sobre `SCHEMA::dbo`.

---

## Fase 2. API .NET contra Pruebas

### Tarea 8: Retirar y mover fallan si la pieza ya no está

**Ficheros:**
- Modificar: `api-net/servidor/Sql/CambiosInventario.cs`
- Modificar: `api-net/servidor/Sql/InventarioSql.cs` (traducir el error `50001` a `ErrorNegocio.NoExiste("El artículo ya no está en ese hueco.")`)
- Modificar: `api-net/servidor/Memoria/InventarioMemoria.cs` (mismo comportamiento)
- Prueba: `api-net/pruebas/PruebasInventario.cs`

**Interfaces:** sin cambios en `IInventario`; `Retirar` y `Mover` lanzan `ErrorNegocio` cuando la existencia no está.

- [ ] **Paso 1:** escribir la prueba que falla:

```csharp
[Fact]
public async Task Retirar_dos_veces_la_misma_pieza_falla_la_segunda_sin_historico()
{
    await Ubicar("SOL 020");
    var id = _e.Almacen.Existencias[0].Id;
    var peticion = new PeticionRetirar { ExistenciaId = id };
    await _e.Inventario.Retirar(_carretillero, peticion);

    await Assert.ThrowsAsync<ErrorNegocio>(() => _e.Almacen.Inventario.Retirar(id, new("PRUEBA\\usuario", null)));
    Assert.Equal(2, _e.Almacen.Movimientos.Count); // UBICAR + RETIRAR, ninguna más
}
```

(La segunda llamada va directa al almacén para simular la carrera que el servicio no ve; si `AlmacenMemoria` no expone `Inventario`, usar `new InventarioMemoria(_e.Almacen)`.)
- [ ] **Paso 2:** `dotnet test --filter Retirar_dos_veces` → FAIL.
- [ ] **Paso 3:** en `Retirar` y `Mover` de `CambiosInventario`, comprobar la existencia antes del `INSERT` del histórico: `IF NOT EXISTS (SELECT 1 FROM wms.Existencia WITH (UPDLOCK, HOLDLOCK) WHERE Id = @existenciaId) THROW 50001, 'NO_EXISTE', 1;`. Igual en memoria.
- [ ] **Paso 4:** `dotnet test` → todas superadas.
- [ ] **Paso 5:** commit `fix: retirar y mover rechazan una pieza que ya no está`.

### Tarea 9: Reglas de ubicar que faltan (duplicado, hueco inactivo)

**Ficheros:**
- Modificar: `api-net/servidor/Datos/IInventario.cs` (añadir `Task<Localizacion?> DondeEsta(string articulo, string orden);`)
- Modificar: `api-net/servidor/Datos/IFabrica.cs` (`HuecoDetalle` gana `bool Activa`)
- Modificar: `api-net/servidor/Sql/InventarioSql.cs`, `Sql/ConsultasInventario.cs`, `Sql/FabricaSql.cs`, `Memoria/InventarioMemoria.Consultas.cs`, `Memoria/FabricaMemoria.cs`
- Modificar: `api-net/servidor/Inventario/ServicioInventario.cs`
- Prueba: `api-net/pruebas/PruebasInventario.cs`

**Interfaces:**
- Produce: `IInventario.DondeEsta(articulo, orden)` → `Localizacion` o `null`; compara con `TrimEnd` y sin mayúsculas; con `orden` vacía devuelve siempre `null`.
- Produce: `HuecoDetalle.Activa`.

- [ ] **Paso 1:** pruebas que fallan:
  - `Ubicar_rechaza_articulo_y_OF_ya_ubicados_y_dice_donde`: ubicar `cl347`/`of26-412` en `SOL 020`, luego `CL347 `/`OF26-00412` en `SOL 021` → `ErrorNegocio` cuyo mensaje contiene `SOL 020`; `Existencias.Count == 1`.
  - `Ubicar_sin_OF_se_puede_repetir`: dos veces `TEXTO LIBRE` con `Orden = ""` → dos existencias.
  - `Ubicar_en_hueco_inactivo_falla`: marcar el hueco inactivo en el almacén → `ErrorNegocio` «El hueco no está en uso».
  - `Mover_a_hueco_inactivo_falla`.
- [ ] **Paso 2:** `dotnet test` → las cuatro FAIL.
- [ ] **Paso 3:** implementar. Mensaje del duplicado: `$"Ya está ubicado en {l.Estanteria} {l.Ubicacion}."`. Comprobación del hueco inactivo en `ServicioInventario.Hueco()` para ubicar y destino de mover.
- [ ] **Paso 4:** `dotnet test` → todas superadas.
- [ ] **Paso 5:** commit `feat: ubicar rechaza duplicados y huecos sin uso`.

### Tarea 10: Contenido de una estantería y hueco por código

**Ficheros:**
- Modificar: `IInventario.cs` (añadir `Task<IReadOnlyList<Existencia>> EnEstanteria(string estanteria);`)
- Modificar: `IFabrica.cs` (añadir `Task<HuecoDetalle?> HuecoPorCodigo(string estanteria, string codigo);`)
- Modificar: implementaciones Sql y Memoria correspondientes
- Modificar: `api-net/servidor/Inventario/RutasInventario.cs`
- Prueba: crear `api-net/pruebas/PruebasConsultas.cs`

**Interfaces (las usa el cliente en las Tareas 14 a 18):**
- `GET /api/estanterias/{codigo}/existencias` → `Existencia[]` de todos sus huecos (coste a `null` si la sesión no `VeCostes`, igual que `ExistenciasDe`).
- `GET /api/huecos/por-codigo?estanteria=PRE&codigo=001` → `HuecoDetalle` o 404 «El hueco no existe».

- [ ] **Paso 1:** pruebas que fallan: `EnEstanteria_devuelve_las_existencias_de_todos_sus_huecos`; `HuecoPorCodigo_encuentra_con_espacios_y_minusculas` (`" pre "`, `"001 "`); `HuecoPorCodigo_de_otra_estanteria_devuelve_null`.
- [ ] **Paso 2:** `dotnet test` → FAIL.
- [ ] **Paso 3:** implementar y añadir las dos rutas al grupo `lectura`.
- [ ] **Paso 4:** `dotnet test` → superadas.
- [ ] **Paso 5:** commit `feat: api con contenido por estanteria y hueco por codigo`.

### Tarea 11: Pruebas de integración contra Pruebas

**Ficheros:**
- Crear: `api-net/pruebas-integracion/Wms.PruebasIntegracion.csproj` (mismas versiones de xUnit que `pruebas/`)
- Crear: `api-net/pruebas-integracion/BaseDePruebas.cs` (lee `WMS_SQL_PRUEBAS`; si falta, las pruebas se omiten con `Skip` y el motivo)
- Crear: `api-net/pruebas-integracion/PruebasSql.cs`
- Modificar: `api-net/WmsApi.slnx`

**Interfaces:** consume `InventarioSql`, `FabricaSql`, `BaseDatos` con la cadena de `WMS_SQL_PRUEBAS` (cuenta `agente_wms` en Pruebas; la variable la pone Dani en su sesión, nunca en ficheros).

- [ ] **Paso 1:** pruebas, cada una con un artículo propio `PRUEBA-IT-<guid corto>` y limpieza al final mediante `Retirar`:
  - `Ubicar_retirar_y_mover_dejan_existencia_e_historico_correctos` (tipos `tinyint`/`bit` leídos sin error).
  - `Retirar_dos_veces_lanza_NoExiste`.
  - `Huecos_de_PRE_coinciden_con_el_script` (número de huecos de `PRE` igual al de `11_huecos_pre_a_ple.sql`).
  - `Agente_wms_no_puede_leer_dbo` (`SELECT TOP 1 1 FROM dbo.tbMaestroArticulo` lanza `SqlException` de permiso).
- [ ] **Paso 2:** sin la variable: `dotnet test` → omitidas con motivo. Con la variable (Dani): todas superadas.
- [ ] **Paso 3:** borrar de `wms.Movimiento` no se puede (sin permiso): apuntar en `api-net/README.md` que las pruebas dejan líneas `PRUEBA-IT-*` en el histórico de Pruebas.
- [ ] **Paso 4:** commit `test: pruebas de integracion contra SQL de Pruebas`.

### Tarea 12: Configuración segura y revisión de seguridad

**Ficheros:**
- Modificar: `api-net/servidor/Program.cs` (cargar `appsettings.Production.json` si existe; error claro y salida si falta `ConnectionStrings:Wms` o `Grupos`)
- Modificar: `api-net/README.md` (cómo poner `ConnectionStrings__Wms` y `Grupos__*` en el 10.0.0.21)

- [ ] **Paso 1:** prueba `Arranque_sin_cadena_falla_con_mensaje_claro` con `WebApplicationFactory<Program>` y `Datos:Origen=Sql` sin cadena → excepción con texto «Falta la cadena de conexión 'Wms'».
- [ ] **Paso 2:** implementar y `dotnet test` → superadas.
- [ ] **Paso 3:** lanzar `security-reviewer` sobre `api-net/` (inyección SQL, autorización por sección, cabecera `X-Wms`, errores sin detalles internos, logs sin datos personales). Corregir lo crítico y lo alto.
- [ ] **Paso 4:** commit `fix: configuracion obligatoria y correcciones de la revision de seguridad`.

---

## Fase 3. Conectar la interfaz

### Tarea 13: La API sirve la interfaz y el interruptor

**Ficheros:**
- Crear: `api-net/servidor/Seguridad/CabecerasSeguridad.cs` (CSP `default-src 'self'`, `frame-ancestors 'none'`, `X-Content-Type-Options`, `Referrer-Policy`; comprobación de `Host` contra `AllowedHosts` de producción)
- Crear: `api-net/servidor/Publicacion/Interfaz.cs` (`UseStaticFiles` + `MapFallbackToFile("index.html")` desde `wwwroot/`)
- Crear: `api-net/servidor/wwwroot/origen.json` con `{ "inventario": "firebase" }`
- Modificar: `api-net/servidor/Program.cs`
- Prueba: `api-net/pruebas/PruebasPublicacion.cs`

**Interfaces:** produce `GET /origen.json` → `{ "inventario": "firebase" | "api" }`. Se cambia editando ese fichero en el servidor, sin recompilar.

- [ ] **Paso 1:** pruebas: `Raiz_devuelve_index_html_con_CSP`; `Origen_json_se_sirve_sin_autenticacion`; `Ruta_api_sin_cabecera_X_Wms_en_POST_da_400` (ya existe la regla; la prueba la fija).
- [ ] **Paso 2:** implementar; `dotnet test` → superadas.
- [ ] **Paso 3:** revisar que el CSP no rompe la interfaz: `npm run build` en `aplicacion/`, copiar `dist/` a `wwwroot/` en local, arrancar la API con `Datos:Origen=Memoria` en `127.0.0.1` y abrir la vista previa; sin errores CSP en la consola. Si Firebase lo necesita mientras conviva, añadir solo sus dominios exactos a `connect-src`.
- [ ] **Paso 4:** commit `feat: la api sirve la interfaz con cabeceras de seguridad`.

### Tarea 14: Cliente HTTP y lector del interruptor

**Ficheros:**
- Crear: `aplicacion/lib/api/wms/http.ts`
- Crear: `aplicacion/lib/api/wms/origen.ts`
- Prueba: `aplicacion/lib/api/wms/http.test.ts`, `aplicacion/lib/api/wms/origen.test.ts`

**Interfaces:**
- `wmsGet<T>(ruta: string): Promise<T>` y `wmsPost<T>(ruta: string, cuerpo: unknown): Promise<T>`: `credentials: 'include'`, cabecera `X-Wms: 1` en POST; error de la API → `Error` con el `mensaje` que manda `UseErroresWms`; sin red → `Error('Sin conexión con el servidor del almacén.')`.
- `origenInventario(): Promise<'firebase' | 'api'>`: lee `/origen.json` una vez por carga; si falla, `'firebase'`.

- [ ] **Paso 1:** pruebas con `fetch` simulado: POST lleva `X-Wms`; un 409 con `{ mensaje: 'Ya está ubicado en PRE 001.' }` lanza ese texto; fallo de red da el texto fijo; `origen.json` ilegible → `'firebase'`.
- [ ] **Paso 2:** `npm test -- wms` en `aplicacion/` → FAIL; implementar; → PASS.
- [ ] **Paso 3:** commit `feat(app): cliente http de la api del wms y lectura del origen`.

### Tarea 15: Estanterías y huecos desde la API

**Ficheros:**
- Crear: `aplicacion/lib/api/wms/estanterias.ts` (convierte `Hueco[]` + `Existencia[]` de la API en el `ShelfLocationState[]` que hoy produce `mapSnapshot` en `hooks/useShelf.ts`)
- Crear: `aplicacion/hooks/useShelfApi.ts`
- Modificar: `aplicacion/hooks/useShelf.ts` (si `origenInventario() === 'api'`, delega en `useShelfApi`; si no, igual que hoy)
- Prueba: `aplicacion/lib/api/wms/estanterias.test.ts`

**Interfaces:** consume `GET /api/estanterias/{codigo}/huecos` y `GET /api/estanterias/{codigo}/existencias` (Tarea 10). Refresco cada `INTERVALO_REFRESCO_MS = 5000` mientras la pestaña está visible, y al instante después de cada operación propia.

- [ ] **Paso 1:** prueba: con 2 huecos y 1 existencia de ejemplo, la conversión da el mismo `ShelfLocationState[]` que `mapSnapshot` con los documentos Firestore equivalentes (fijar el ejemplo leyendo `mapSnapshot`).
- [ ] **Paso 2:** FAIL; implementar; PASS.
- [ ] **Paso 3:** con la API en memoria y `origen.json` a `api`, abrir el kiosko en la vista previa: la estantería se dibuja igual que con Firebase (captura de ambas).
- [ ] **Paso 4:** commit `feat(app): estanterias desde la api del wms`.

### Tarea 16: Ubicar, retirar, mover, buscar e histórico desde la API

**Ficheros:**
- Crear: `aplicacion/lib/api/wms/inventario.ts` (mismas firmas que los métodos de ubicar, retirar, mover y buscar de `inventoryApi` en `lib/api/inventoryApi.ts`, traduciendo a `PeticionUbicar`/`PeticionRetirar`/`PeticionMover`; el histórico, desde `GET /api/movimientos`, con la misma forma que la pantalla de histórico actual)
- Modificar: `aplicacion/lib/api/inventoryApi.ts` (cada uno de esos métodos consulta `origenInventario()` y delega)
- Prueba: `aplicacion/lib/api/wms/inventario.test.ts`

- [ ] **Paso 1:** pruebas: ubicar envía `UbicacionId`, `Articulo`, `Orden` y nunca operario ni cuenta distintos de los de la sesión; el error de duplicado llega a la pantalla con su texto; buscar con menos de 3 caracteres no llama a la API.
- [ ] **Paso 2:** FAIL; implementar; PASS. `npm run typecheck` sin errores.
- [ ] **Paso 3:** recorrido en la vista previa con la API en memoria: ubicar, ver la pieza, mover, buscar, retirar. Captura de cada paso.
- [ ] **Paso 4:** commit `feat(app): ubicar, retirar, mover y buscar contra la api del wms`.

### Tarea 17: Publicación en el 10.0.0.21 contra Pruebas **[PERSONA + agente]**

**Ficheros:**
- Crear: `C:\WMS\api-net\publicar\Publicar.ps1` (compila `aplicacion/`, publica la API con `dotnet publish -c Release`, copia `dist/` a `wwwroot/`, deja la carpeta lista; sin contraseñas)
- Crear: `\\10.0.0.21\c$\Users\Public\Desktop\WMS-API-INSTALAR.md` (paso a paso de copiar y pegar: servicio de Windows, variables `ConnectionStrings__Wms` y `Grupos__*` con `Read-Host -AsSecureString`, certificado HTTPS, regla de firewall solo para la subred de planta, cómo volver atrás)

- [ ] **Paso 1 (agente):** escribir ambos ficheros. El documento del escritorio se deja allí solo con permiso de Dani.
- [ ] **Paso 2 (Dani):** decidir puerto, certificado y subred; aprobar la regla de firewall; seguir el documento apuntando a Pruebas.
- [ ] **Paso 3 (agente):** desde este PC, `Invoke-WebRequest https://10.0.0.21:<puerto>/origen.json` → 200; `/api/estanterias` sin credenciales → 401.
- [ ] **Paso 4 (Dani):** en un kiosko de prueba con Chrome, comprobar que entra con la cuenta de AD sin pedir contraseña (si la pide, Informática añade el sitio a la zona de intranet o a la directiva `AuthServerAllowlist`).
- [ ] **Paso 5:** recorrido completo en ese kiosko con `origen.json` a `api`. Sin tocar los kioskos de producción.

---

## Fase 4. Hojas de ruta

### Tarea 18: Lector de QR de hueco

**Ficheros:**
- Modificar: `aplicacion/lib/qrParser.ts` (nuevo tipo de resultado `{ tipo: 'hueco', estanteria, codigo }` para `UB:`; la pieza pasa a `{ tipo: 'pieza', ... }`)
- Modificar: `api-net/compartido/Etiqueta.cs` (añadir `public static (string Estanteria, string Codigo)? LeerHueco(string? texto)`)
- Prueba: `aplicacion/lib/qrParser.test.ts`, `api-net/pruebas/PruebasEtiqueta.cs`

- [ ] **Paso 1:** pruebas en ambos lados: `"UB:PRE/001"` → `PRE`,`001`; `"ub:pre/urg mec-pre 001 "` → `PRE`,`URG MEC-PRE 001`; `"UB:PRE"` (sin código) → no válido; `"CL347 // OF26-412"` sigue siendo pieza; `"UB:PRE/001"` nunca se lee como pieza.
- [ ] **Paso 2:** FAIL; implementar; PASS (`dotnet test` y `npm test -- qrParser`).
- [ ] **Paso 3:** commit `feat: lectura de qr de hueco UB:ESTANTERIA/CODIGO`.

> Nota de orden: esta tarea es del lector y se puede hacer en paralelo a la Fase 3; va aquí por la numeración. La pantalla que la usa es la Tarea 21.

### Tarea 19: Hoja de ruta definitiva en la carpeta de la app **[agente + PERSONA]**

**Ficheros:**
- Crear: `C:\WMS\hojas-de-ruta\definitiva\` (`rptHojaRuta_Favram_WMS_vertical.rpt` y sus 3 PDF de `2 VERTICAL CON ROJO`)
- Crear: `C:\WMS\hojas-de-ruta\herramienta\` (contenido de `C:\AgenteClaude\2 HERRAMIENTAS\hoja-ruta-wms\` sin `fuente\`)
- Crear: `C:\WMS\hojas-de-ruta\fuente\` (`LibreBarcode128-Regular.ttf`, `OFL.txt`)
- Crear: `C:\WMS\hojas-de-ruta\descartadas.zip` (carpetas 1, 3 y 4) y añadirlo a `.gitignore`
- Crear: `C:\WMS\hojas-de-ruta\README.md` (qué es cada cosa, cómo regenerar, cómo instalar la fuente, que el original de `C:\Client\Informes` no se toca)
- Modificar: `MAPA.md`; memoria del agente `referencia-informes-solmicro-hoja-ruta.md` (rutas nuevas)

- [ ] **Paso 1 (agente):** copiar, comprobar por hash (`Get-FileHash`) que los ficheros copiados son idénticos y, con el sí de Dani, borrar los originales del Escritorio y de `2 HERRAMIENTAS`.
- [ ] **Paso 2 (agente):** commit `feat: hoja de ruta WMS definitiva dentro del repositorio` (el `.rpt` de 6 MB sí se versiona; el zip no).
- [ ] **Paso 3 (Informática/Dani):** instalar la fuente en los PC que imprimen (guía en el README); imprimir la OF26-05481 desde Solmicro Pruebas.
- [ ] **Paso 4 (Dani):** leer la hoja impresa con la pistola en el kiosko de prueba → debe salir `ARTÍCULO // OF` correcto.
- [ ] **Paso 5 (Informática):** subir el informe al servidor de Solmicro desde Consola > Informes.

---

## Fase 5. QR de estanterías

### Tarea 20: Generador de etiquetas QR

**Ficheros:**
- Crear: `C:\WMS\herramientas\etiquetas-qr\EtiquetasQr.csproj` (QRCoder con versión exacta fijada, añadida solo con permiso de Dani)
- Crear: `C:\WMS\herramientas\etiquetas-qr\Program.cs` (entrada: CSV `Estanteria;Codigo;Seccion`; salida: un HTML A4 por estantería para imprimir desde el navegador)
- Crear: `C:\WMS\herramientas\etiquetas-qr\Etiqueta.cs` (dibuja una etiqueta: QR SVG, texto `PRE 001` grande, franja con el color de la sección)
- Crear: `C:\WMS\herramientas\etiquetas-qr\consulta_huecos.sql` (solo lectura, para sacar el CSV con `agente_ro`)
- Crear: `C:\WMS\herramientas\etiquetas-qr\README.md`
- Prueba: `C:\WMS\herramientas\etiquetas-qr\pruebas\PruebasEtiquetas.cs`

**Interfaces:** `string ContenidoQr(string estanteria, string codigo)` → `$"UB:{estanteria.Trim().ToUpperInvariant()}/{codigo.Trim().ToUpperInvariant()}"`. Tamaño por parámetro `--lado-mm` (por defecto 100), que se fija tras el piloto.

- [ ] **Paso 1:** pruebas: `ContenidoQr(" pre ", "001 ") == "UB:PRE/001"`; el HTML de `PRE` tiene tantas etiquetas como huecos de `PRE` en el CSV; el texto escapa caracteres HTML.
- [ ] **Paso 2:** FAIL; implementar; PASS.
- [ ] **Paso 3:** generar las etiquetas de una sola estantería para el piloto y abrir el HTML en la vista previa; leer un QR de la pantalla con la pistola → `UB:PRE/001`.
- [ ] **Paso 4:** commit `feat: generador de etiquetas qr de huecos`.

### Tarea 21: Pantalla del carretillero (pieza + hueco)

**Ficheros:**
- Crear: `aplicacion/components/carretillero/UbicarConPistola.tsx` (estado: esperando pieza o hueco; muestra lo leído; botón Confirmar)
- Crear: `aplicacion/components/carretillero/ubicarConPistolaEstado.ts` (máquina de estados pura)
- Modificar: la vista del carretillero en `aplicacion/components/carretillero/` para añadir el acceso
- Prueba: `aplicacion/components/carretillero/ubicarConPistolaEstado.test.ts`

**Interfaces:** consume `Etiqueta`/`qrParser` (Tarea 18), `GET /api/huecos/por-codigo` (Tarea 10) e `inventoryApi` (Tarea 16).

- [ ] **Paso 1:** pruebas de la máquina de estados: pieza y luego hueco → listo para confirmar; hueco y luego pieza → listo; dos piezas seguidas → la segunda sustituye a la primera y lo dice; hueco inexistente → mensaje «El hueco no existe» y vuelve a esperar hueco; botón «Elegir hueco a mano» si el QR no se lee.
- [ ] **Paso 2:** FAIL; implementar; PASS.
- [ ] **Paso 3:** en la vista previa, a tamaño de tablet, simular la pistola escribiendo en el campo (sin teclas reales sobre el PC en uso) y comprobar el recorrido completo. Botones grandes (mínimo 48 px), contraste AA, sin emojis.
- [ ] **Paso 4:** commit `feat(app): ubicar desde la carretilla con pistola`.

### Tarea 22a: Piloto y colocación **[PERSONA + agente]**

- [ ] **Paso 1 (Dani):** imprimir las etiquetas de una estantería y colocarlas en todos sus niveles.
- [ ] **Paso 2 (Dani y carretillero):** leer cada nivel desde la carretilla con la pistola de largo alcance; apuntar distancia y altura máximas con lectura fiable.
- [ ] **Paso 3 (agente):** fijar `--lado-mm` con el resultado, generar las 428 y una guía de colocación por estantería con casilla de «leído al colocar».
- [ ] **Paso 4 (Dani):** imprimir en material resistente y colocar.

---

## Fase 6. Migración y arranque

### Tarea 23: Exportación de lo ubicado en Firestore

**Ficheros:**
- Crear: `C:\WMS\herramientas\migracion-sql\README.md`

- [ ] **Paso 1:** leer `aplicacion/components/admin/ProfessionalInventoryExport.tsx` y comprobar si su exportación trae estantería, hueco, artículo, OF, cantidad, coste, operario y fecha. Si los trae, la fuente es esa exportación (la hace Dani desde el panel). Si no, proponer a Dani un programa .NET de solo lectura con `Google.Cloud.Firestore` (dependencia nueva, con permiso) y planificarlo antes de seguir.
- [ ] **Paso 2 (Dani):** con su permiso, exportar desde producción y dejar el fichero en `C:\WMS\herramientas\migracion-sql\entrada\` (ignorado por git).

### Tarea 24: Conversión a script de carga y comprobación

**Ficheros:**
- Crear: `C:\WMS\herramientas\migracion-sql\MigracionSql.csproj`, `Lectura.cs` (lee la exportación), `Revision.cs` (lista de problemas), `Script.cs` (genera el `.sql`)
- Prueba: `C:\WMS\herramientas\migracion-sql\pruebas\PruebasMigracion.cs`

**Interfaces:**
- Entrada: exportación de la Tarea 23 y CSV de huecos (`consulta_huecos.sql` de la Tarea 20, sobre la base destino).
- Salida: `salida\18_carga_existencias.sql` (inserta en `wms.Existencia` y una línea `MIGRACION` por pieza en `wms.Movimiento`, en una transacción, y se detiene si `wms.Existencia` no está vacía) y `salida\revision.csv`.

- [ ] **Paso 1:** pruebas: hueco que no existe en SQL → va a `revision.csv` con el motivo y no al script; OF `of26-412` → `OF26-00412`; artículo y OF repetidos → a revisión; artículo con espacio final → recortado; el script contiene una comprobación de que la base es `SolmicroERP6_Favram` o `_Pruebas`.
- [ ] **Paso 2:** FAIL; implementar; PASS.
- [ ] **Paso 3:** ejecutar con la exportación real contra los huecos de Pruebas; repasar `revision.csv` con Dani hasta dejarlo vacío o decidido línea a línea.
- [ ] **Paso 4:** commit `feat: conversion de la exportacion de firestore a script sql`.

### Tarea 25: Ensayo completo en Pruebas **[PERSONA + agente]**

- [ ] **Paso 1 (persona):** ejecutar `18_carga_existencias.sql` en Pruebas.
- [ ] **Paso 2 (agente):** programa de comparación independiente (otro proyecto, no reutiliza el código de la Tarea 24): cuenta y contenido por hueco entre la exportación y `wms.Existencia` (leída con `agente_ro`). Esperado: 0 diferencias.
- [ ] **Paso 3:** kiosko de prueba con `origen.json` a `api` contra Pruebas: comprobar a ojo tres estanterías contra producción.

### Tarea 26: Cambio a producción **[PERSONA + agente]**

**Ficheros:**
- Crear: `C:\WMS\documentacion\guias\CAMBIO-A-SQL.md` (guion con horas, responsables, comprobaciones y vuelta atrás)
- Crear: `C:\WMS\herramientas\migracion-sql\VueltaAFirestore\` (programa preparado que, si hay que volver atrás, saca lo ubicado en SQL desde el cambio para cargarlo en Firestore; se prueba en Pruebas antes del cambio)

- [ ] **Paso 1 (agente):** escribir el guion y la herramienta de vuelta atrás; probarla en Pruebas.
- [ ] **Paso 2 (Dani):** fijar fecha sin producción y dar el sí al cambio.
- [ ] **Paso 3 (persona):** ejecutar `01` a `17` en `SolmicroERP6_Favram` con las comprobaciones del `LEEME.md`.
- [ ] **Paso 4 (Dani):** dejar Firebase sin operaciones (avisar a planta), exportar de nuevo y generar la carga final.
- [ ] **Paso 5 (persona):** ejecutar `18_carga_existencias.sql` en producción. Agente: comparación independiente → 0 diferencias.
- [ ] **Paso 6 (Dani):** cambiar la variable del 10.0.0.21 a producción, poner `origen.json` a `api` y que los kioskos apunten a la nueva dirección (actualizar `KIOSKO_LANZAR.bat` solo en su URL, con permiso).
- [ ] **Paso 7:** recorrido en cada sección con un operario. Si algo falla: `origen.json` a `firebase` y herramienta de vuelta atrás.

---

## Fase 7. Estabilización y retirada de Firebase

### Tarea 27: Retirada de Firebase **[PERSONA + agente]**

- [ ] **Paso 1:** tras las semanas acordadas sin incidencias, el agente lista lo que se apaga y lo que se borra del repositorio (`servidor/`, `bridge/`, `base-de-datos/firestore.rules` e índices, `.firebase`, `firebase.json`, `.firebaserc`, código de Firebase en `aplicacion/` que ya no se use) y Dani lo aprueba.
- [ ] **Paso 2 (Dani):** apagar Functions y Hosting, parar el servicio «ERP Bridge WMS», borrar la clave de la cuenta de servicio y la entrada de KeePass.
- [ ] **Paso 3 (agente):** borrar del repositorio lo aprobado, quitar el interruptor (todo a la API), `npm run typecheck`, pruebas del cliente y `dotnet test` en verde; actualizar `MAPA.md`, `README.md` y `CLAUDE.md` del repositorio.
- [ ] **Paso 4:** commit `chore: retirada de firebase del wms`.
- [ ] **Paso 5:** dejar en `documentacion/guias/MANTENIMIENTO.md` la revisión periódica (rendimiento, seguridad, dependencias, copias de seguridad de `wms`, registro de cambios) y, si Dani quiere, programarla.

---

## Orden y dependencias

| Bloque | Tareas | Depende de |
|---|---|---|
| Limpieza | 1 → 2 → 3 → 4 | — |
| Base de datos | 5 → 6 → 7 | 4 |
| API | 8, 9, 10 (en cualquier orden) → 11 → 12 | 4 (11 necesita 7) |
| Interfaz | 13 → 14 → 15 → 16 → 17 | 10, 12 |
| Hoja de ruta | 19 | 4 (en paralelo a API e interfaz) |
| QR | 18 → 20 → 21 → 22a | 18 y 20 tras 10; 21 tras 16 |
| Migración | 23 → 24 → 25 → 26 | 17, 22a |
| Retirada | 27 | 26 y semanas estables |
