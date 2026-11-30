namespace Wms.Servidor.Sql;

/// <summary>
/// Cada cambio guarda la existencia y su línea de histórico en una sola transacción:
/// o se hacen las dos cosas o ninguna.
/// </summary>
public static class CambiosInventario
{
    public const string Ubicar = """
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        INSERT INTO wms.Existencia
            (UbicacionId, ArticuloCodigo, OrdenFabricacion, Cantidad, CosteUnitario, OperarioNumero, CuentaAD)
        VALUES (@UbicacionId, @Articulo, @Orden, @Cantidad, @CosteUnitario, @OperarioNumero, @Cuenta);
        INSERT INTO wms.Movimiento (Tipo, ArticuloCodigo, OrdenFabricacion, DestinoId, OperarioNumero, CuentaAD)
        VALUES ('UBICAR', @Articulo, @Orden, @UbicacionId, @OperarioNumero, @Cuenta);
        COMMIT;
        """;

    public const string Retirar = """
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        INSERT INTO wms.Movimiento (Tipo, ArticuloCodigo, OrdenFabricacion, OrigenId, OperarioNumero, CuentaAD)
        SELECT 'RETIRAR', ArticuloCodigo, OrdenFabricacion, UbicacionId, @OperarioNumero, @Cuenta
        FROM wms.Existencia WHERE Id = @existenciaId;
        DELETE FROM wms.Existencia WHERE Id = @existenciaId;
        COMMIT;
        """;

    public const string Mover = """
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        INSERT INTO wms.Movimiento (Tipo, ArticuloCodigo, OrdenFabricacion, OrigenId, DestinoId, OperarioNumero, CuentaAD)
        SELECT 'MOVER', ArticuloCodigo, OrdenFabricacion, UbicacionId, @destinoId, @OperarioNumero, @Cuenta
        FROM wms.Existencia WHERE Id = @existenciaId;
        UPDATE wms.Existencia SET UbicacionId = @destinoId WHERE Id = @existenciaId;
        COMMIT;
        """;
}
