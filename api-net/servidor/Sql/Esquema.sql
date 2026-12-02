-- Base SQLite del WMS. Se aplica al arrancar la API; solo crea lo que falta (nunca borra).
-- Fechas en texto ISO, hora local. Tablas STRICT: SQLite comprueba los tipos.

-- Cada hueco. El dibujo (bloque, fila, columna) se copia de fabrica.json al arrancar.
CREATE TABLE IF NOT EXISTS Ubicacion (
    Id           INTEGER PRIMARY KEY,
    Estanteria   TEXT    NOT NULL,
    Seccion      TEXT    NOT NULL,
    Codigo       TEXT    NOT NULL,
    Bloque       INTEGER NOT NULL,
    TituloBloque TEXT    NOT NULL,
    Fila         INTEGER NOT NULL,
    Columna      INTEGER NOT NULL,
    Tipo         TEXT    NOT NULL DEFAULT 'NORMAL'
        CHECK (Tipo IN ('NORMAL', 'URGENTE', 'REVISION', 'ALUMINIO', 'REPROCESO', 'SUELO')),
    Nota         TEXT    CHECK (length(Nota) <= 200),
    Activa       INTEGER NOT NULL DEFAULT 1 CHECK (Activa IN (0, 1)),
    UNIQUE (Estanteria, Codigo)
) STRICT;

-- Lo que hay ahora en cada hueco. Retirar = borrar la fila (el rastro queda en Movimiento).
CREATE TABLE IF NOT EXISTS Stock (
    Id          INTEGER PRIMARY KEY,
    UbicacionId INTEGER NOT NULL REFERENCES Ubicacion (Id),
    Articulo    TEXT    NOT NULL CHECK (length(Articulo) BETWEEN 1 AND 40),
    Orden       TEXT    NOT NULL DEFAULT '' CHECK (length(Orden) <= 20),
    Cantidad    INTEGER CHECK (Cantidad > 0),
    CosteCentimos INTEGER CHECK (CosteCentimos >= 0),   -- euros x 100: sin decimales binarios
    Operario    TEXT,                       -- número de operario de Solmicro (IDOperario)
    OperarioAprox INTEGER NOT NULL DEFAULT 0 CHECK (OperarioAprox IN (0, 1)),
    Usuario     TEXT    NOT NULL,
    Fecha       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime'))
) STRICT;
CREATE INDEX IF NOT EXISTS IX_Stock_Ubicacion ON Stock (UbicacionId);
CREATE INDEX IF NOT EXISTS IX_Stock_Articulo  ON Stock (Articulo, Orden);

-- Histórico: solo se añade. Los disparadores impiden cambiarlo o borrarlo.
CREATE TABLE IF NOT EXISTS Movimiento (
    Id       INTEGER PRIMARY KEY,
    Fecha    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime')),
    Tipo     TEXT    NOT NULL CHECK (Tipo IN ('UBICAR', 'RETIRAR', 'MOVER')),
    Articulo TEXT    NOT NULL,
    Orden    TEXT    NOT NULL DEFAULT '',
    Origen   INTEGER REFERENCES Ubicacion (Id),
    Destino  INTEGER REFERENCES Ubicacion (Id),
    Operario TEXT,
    OperarioAprox INTEGER NOT NULL DEFAULT 0 CHECK (OperarioAprox IN (0, 1)),
    Usuario  TEXT    NOT NULL,
    CHECK ((Tipo = 'UBICAR'  AND Origen IS NULL     AND Destino IS NOT NULL) OR
           (Tipo = 'RETIRAR' AND Origen IS NOT NULL AND Destino IS NULL) OR
           (Tipo = 'MOVER'   AND Origen IS NOT NULL AND Destino IS NOT NULL))
) STRICT;
CREATE INDEX IF NOT EXISTS IX_Movimiento_Articulo ON Movimiento (Articulo, Orden);
CREATE TRIGGER IF NOT EXISTS Movimiento_SinCambios BEFORE UPDATE ON Movimiento
BEGIN SELECT RAISE(ABORT, 'El historico no se modifica'); END;
CREATE TRIGGER IF NOT EXISTS Movimiento_SinBorrar BEFORE DELETE ON Movimiento
BEGIN SELECT RAISE(ABORT, 'El historico no se borra'); END;

-- Qué grupo de Directorio Activo opera qué sección. Sin fila = sin acceso.
CREATE TABLE IF NOT EXISTS Permiso (
    GrupoAD TEXT NOT NULL,
    Seccion TEXT NOT NULL,
    PRIMARY KEY (GrupoAD, Seccion)
) STRICT;


-- Avisos al carretillero, alertas urgentes y suministros de soldadura.
CREATE TABLE IF NOT EXISTS Recogida (
    Id           INTEGER PRIMARY KEY,
    Tipo         TEXT    NOT NULL CHECK (Tipo IN ('RECOGER', 'TRAER', 'RECEPCION', 'BAJAR_MATERIAL')),
    Estado       TEXT    NOT NULL DEFAULT 'PENDIENTE' CHECK (Estado IN ('PENDIENTE', 'RECIBIDA', 'COMPLETADA')),
    Estanteria   TEXT    NOT NULL CHECK (length(Estanteria) <= 10),
    Articulo     TEXT    CHECK (length(Articulo) <= 40),
    Orden        TEXT    CHECK (length(Orden) <= 20),
    Operario     TEXT,                       -- operario de la OF (Solmicro), no el autor: el autor es Usuario
    Usuario      TEXT    NOT NULL,
    Creada       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime')),
    RecibidaPor  TEXT,
    Recibida     TEXT,
    CompletadaPor TEXT,
    Completada   TEXT
) STRICT;

CREATE TABLE IF NOT EXISTS Alerta (
    Id       INTEGER PRIMARY KEY,
    Texto    TEXT NOT NULL CHECK (length(Texto) <= 300),
    Articulo TEXT NOT NULL CHECK (length(Articulo) <= 40),
    Orden    TEXT NOT NULL CHECK (length(Orden) <= 20),
    Usuario  TEXT NOT NULL,
    Creada   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime')),
    ResueltaPor TEXT,
    Resuelta TEXT
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS UX_Alerta_Abierta ON Alerta (Articulo, Orden) WHERE Resuelta IS NULL;

CREATE TABLE IF NOT EXISTS Suministro (
    Id          INTEGER PRIMARY KEY,
    Estanteria  TEXT NOT NULL CHECK (length(Estanteria) <= 10),
    Descripcion TEXT NOT NULL CHECK (length(Descripcion) <= 120),
    Codigo      TEXT CHECK (length(Codigo) <= 60),
    Orden       TEXT CHECK (length(Orden) <= 20),
    Usuario     TEXT NOT NULL,
    Creado      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime'))
) STRICT;

-- Copia local de los fichajes de Solmicro (tbOFControl) de las OF que están en las estanterías.
-- Id es el del fichaje en Solmicro. Fin vacío = fichaje abierto. Solo se lee de Solmicro, nunca se escribe.
CREATE TABLE IF NOT EXISTS Trabajo (
    Id        INTEGER PRIMARY KEY,
    Orden     TEXT NOT NULL,
    Secuencia INTEGER NOT NULL,
    Centro    TEXT NOT NULL,
    Operacion TEXT NOT NULL,
    Operario  TEXT NOT NULL,
    Inicio    TEXT NOT NULL,
    Fin       TEXT,
    Leido     TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS IX_Trabajo_Orden ON Trabajo (Orden, Inicio);
