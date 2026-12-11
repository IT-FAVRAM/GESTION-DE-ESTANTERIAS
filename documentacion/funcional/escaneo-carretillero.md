# Escaneo del carretillero (código de barras y QR de ubicación)

Diseño del 01/12/2026. Solo para el rol **CARRETILLERO** de momento. Nada desplegado.

## Qué se escanea

| Código | Dónde está | Qué lleva | Ejemplo |
|---|---|---|---|
| Etiqueta de artículo | En la pieza o el palé | Artículo y OF | `CL34712023 \| OF25-07221` (también `//`) |
| QR de ubicación | Pegado en cada hueco (460, impresos con `qr-ubicaciones/`) | `UB:` + estantería + `/` + hueco | `UB:SOL/001`, `UB:PRE/URG MEC-PRE 001` |

La app distingue los dos solo por el contenido: si empieza por `UB:` es una ubicación; si lleva una OF, es un artículo.
Cualquier otra cosa se rechaza con un aviso, sin hacer nada.

## Los cuatro casos

### 1. Ubicar sin pulsar nada (uno o varios artículos)
1. El carretillero escanea un artículo: entra en la **bandeja** (lo que ya existe hoy).
2. Puede seguir escaneando más: se acumulan (sin repetidos).
3. Escanea el **QR del hueco**: se ubican **todos** los de la bandeja en ese hueco, sin más pulsaciones.
4. Mensaje: «3 artículos ubicados en SOL 001». La bandeja se vacía.

Si el hueco es de otra estantería, la app cambia a esa estantería sola.

### 2. Ubicar después de pulsar «Ubicar»
Igual que el caso 1: pulsar «Ubicar» solo abre la espera de escaneos. Uno o varios artículos y el QR del hueco cierran la operación.
Se puede seguir tocando la celda en pantalla como hasta ahora.

### 3. Retirar escaneando el hueco
1. Con la bandeja vacía, el carretillero escanea el **QR del hueco**.
2. Se abre la lista de lo que hay en ese hueco (la misma ventana de «Retirar» de hoy).
3. Escanea la etiqueta de un artículo de esa lista: **queda retirado** al momento y sale de la lista.
4. Puede escanear otro del mismo hueco, o cerrar la lista.

Si escanea un artículo que **no** está en ese hueco: aviso «No está en SOL 001» y no se retira nada.

### 4. Lo que NO cambia
- El tecleo manual y tocar celdas siguen igual.
- Los demás roles (operarios, calidad, jefes) no ven nada nuevo.

## Reglas de seguridad y errores
- La operación la valida siempre el servidor (permisos, hueco existente), como hoy. El QR solo elige el hueco.
- Un QR de un hueco que no existe o de otra fábrica: aviso y no se hace nada.
- Huecos de **reproceso** (Calidad): con el QR no se ubica; aviso para hacerlo desde la pantalla (pide cantidad e importe).
- Pieza repartida en **varios huecos**: el QR no adivina cuál mover; aviso para hacerlo desde la pantalla.
- Escaneo repetido del mismo código en menos de 1 s: se ignora (rebote de la pistola).
- **Sin conexión**: no se ubica a ciegas (no se puede saber si la pieza ya estaba en otro hueco). Aviso y la pieza
  sigue pendiente para repetir al volver la red. Tocar la celda en pantalla sigue usando la cola sin conexión de siempre.
- Con **«Ubicar» pulsado**, escanear primero el hueco avisa («primero la pieza»); nunca abre «retirar».
- El QR del hueco **solo funciona en reposo o con «Ubicar»**; en retirar, mover o traer avisa y no hace nada.
- Mecanizado: los huecos PRE 014-046 viven en la colección MEC. El QR dice PRE; la app y el servidor
  (`mover`, `reubicar`, `retirarDeUbicacion`) lo resuelven al hueco físico, para que la pieza no quede donde la pantalla no la enseña.
- Piezas de **subcontratación** (sin OF): no se ubican con el QR; aviso para hacerlo desde la pantalla.
- Mientras se ubica o retira, la pantalla se bloquea y un escaneo nuevo avisa «espera», en vez de perderse.
- Mover entre estanterías conserva todos los datos de la pieza (coste, cantidad, subcontratación...). En el histórico
  queda como **REUBICAR** (entre estanterías) o MOVER (dentro de la misma).
- Si uno de varios artículos falla, los demás se ubican igual y el que falla sigue pendiente, con el motivo en el aviso.
- Pistola con otra distribución de teclado: se acepta `UBÑSOL-001` como `UB:SOL/001`.
- Si en vez del QR se toca la celda, todo funciona como hoy (incluido el aviso de «ya ubicado» con sus opciones).

## Dónde está programado (`aplicacion/`)
| Pieza | Fichero |
|---|---|
| Leer el QR del hueco y comprobar que existe | `lib/scan/codigoHueco.ts` |
| Distinguir hueco y artículo | `lib/scan/clasificarEscaneo.ts` |
| Reglas de los cuatro casos (sin efectos, probadas) | `lib/scan/decidirEscaneo.ts` |
| Ubicar o mover en el servidor | `lib/scan/operacionesHueco.ts`, `lib/scan/colocarVarios.ts` |
| Retirar de un hueco en el servidor | `lib/scan/retirarDeHueco.ts` |
| El escaneo en la app (estado y avisos) | `hooks/useEscaneoCarretillero.ts`, `hooks/escaneoAcciones.ts` |
| Ventana de retirar por hueco | `components/operative/RetiroHuecoModal.tsx` |
| Enganche (pocas líneas) | `hooks/useOperativeShelf.ts`, `components/operative/OperativeShelfArea.tsx` |
| Solo carretillero | `canUseQrHueco` en `lib/operative/operativeConfig.ts` (lo usa `CarretilleroView.tsx`) |
| Pruebas | `lib/scan/*.test.ts` (19 pruebas) |

No hace falta tocar el servidor: usa las operaciones que ya existen (`ubicar`, `mover`, `reubicar` y `retirarDeUbicacion`
de `shelfOperate`), que validan permisos y datos como siempre.

## Decisiones (Dani, 01/12/2026)
- Lector: **pistola** (USB o Bluetooth). La lectura por cámara sigue apagada.
- Ubicar: **directo** al escanear el QR del hueco, sin pedir confirmación.
- Artículo que ya está en otro hueco: se **mueve** (sale del viejo, entra en el nuevo y queda como MOVER en el histórico).

## Pendiente antes de desplegar (revisión de seguridad del 01/12/2026)
- **Probar con una pistola real en un puesto de prueba**, sobre todo Mecanizado (PRE 014-046), mover entre estanterías y retirar por QR.
- Hecho (02/12/2026): el servidor rechaza huecos que no existen (`servidor/src/huecosValidos.ts`, 460 huecos; la prueba `huecosServidor.test.ts` avisa si deja de coincidir con la app) en ubicar, ubicar varios, mover y reubicar.
- Servidor: operario tomado de la sesión, no del cuerpo de la petición (ya era así antes).
- Hecho (02/12/2026): reintentos sin duplicar. `shelfOperate` ejecuta una sola vez cada `opId` (`servidor/src/operacionUnica.ts`, marcas en `_ops`, cerrada a clientes) y el QR repite el mismo `opId` hasta que la operación acaba bien (`lib/scan/opIdPendiente.ts`). Revisión de seguridad (02/12/2026): la marca se pide tras autenticar, se ata a la operación (huella), no se borra si ya se hizo y una marca "a medias" no se reejecuta a ciegas. Pendiente en Firebase: activar una política TTL sobre `_ops.expireAt` (las marcas duran 7 días) al desplegar.
- Hecho (02/12/2026): la ventana de retirar atrapa el foco del teclado (`hooks/useAtraparFoco.ts`) y lo devuelve al cerrarse.
- Hecho (02/12/2026): el primer carácter de la ráfaga que se colaba en el campo enfocado se deshace al confirmar el escaneo, y la pistola no escucha con otra ventana modal encima (`lib/scan/fugaPistola.ts`, `hooks/useScannerCapture.ts`). Hay que comprobarlo con la pistola real.
