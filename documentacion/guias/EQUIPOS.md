# Equipos por sección

Inventario de los ordenadores y tablets que usan la app, con su ID de dispositivo.
Cada equipo se identifica por su `deviceId` (el nombre del documento en la colección de dispositivos).

**Solo lectura:** los equipos marcados así llevan `visualOnly: true` en `aplicacion/lib/schema/devices.ts`.
Ven la información de la sección pero no pueden operar.

## Plegadora

| Equipo | Tipo | deviceId | Notas |
|---|---|---|---|
| Ordenador plegadora (AMADA) | Ordenador | `device_1783320319826_vt0sal` | |
| Ordenador plegadora 2 | Ordenador | `device_1781522157962_dq474z` | |
| Tablet plegadora | Tablet | `device_1781787230852_y56p4q` | |

## Autoplegadora

| Equipo | Tipo | deviceId | Notas |
|---|---|---|---|
| Ordenador autoplegadora | Ordenador | `device_1781153902325_5sapp5` | |
| Tablet autoplegadora | Tablet | `device_1781849436742_oo0xes` | |

## Repasado

| Equipo | Tipo | deviceId | Notas |
|---|---|---|---|
| Ordenador repasado 1 | Ordenador | `device_1781612490504_ral0ku` | |
| Ordenador repasado 2 | Ordenador | `device_1782199883330_h7vdig` | |
| Tablet repasado | Tablet | **Pendiente** | Es el tercer equipo de repasado; falta su ID |

## Soldadura

| Equipo | Tipo | deviceId | Notas |
|---|---|---|---|
| Ordenador soldadura | Ordenador | `device_1781522236899_ct4wdd` | |
| Tablet soldadura | Tablet | **Pendiente** | Es el otro equipo de soldadura; falta su ID |

## Mecanizado

**Pendiente:** falta el inventario de esta sección.

## Montaje

| Equipo | Tipo | deviceId | Notas |
|---|---|---|---|
| Equipo de montaje | — | **Pendiente** | Único equipo de la sección. Solo lectura |

## Almacén

| Equipo | Tipo | deviceId | Notas |
|---|---|---|---|
| Equipo de almacén | — | **Pendiente** | Único equipo de la sección. Solo lectura |

## Avisos

- Todos los IDs siguen el formato `device_<timestamp>_<código>`.
- Antes de dar un ID por bueno, comprobar que existe en la colección de dispositivos. El script `servidor/src/scripts/list_devices.ts` lista los dispositivos registrados. No se ha comprobado ninguno contra la base de datos.
- Equipos sin ID: tablet de repasado, tablet de soldadura, equipo de montaje, equipo de almacén, y toda la sección de mecanizado.
