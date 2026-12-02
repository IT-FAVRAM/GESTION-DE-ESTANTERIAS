namespace Wms.Servidor.Sql;

/// <summary>
/// Cada cambio guarda el stock y su línea de histórico juntos
/// (BaseDatos.Ejecutar abre una transacción): o se hacen las dos cosas o ninguna.
/// El operario (@Operario) y si es aproximado (@Aproximado) salen de los fichajes de Solmicro.
/// </summary>
public static class CambiosInventario
{
    public const string Ubicar = """
        INSERT INTO Stock (UbicacionId, Articulo, Orden, Cantidad, CosteCentimos, Operario, OperarioAprox, Usuario)
        VALUES (@UbicacionId, @Articulo, @Orden, @Cantidad, @CosteCentimos, @Operario, @Aproximado, @Cuenta);
        INSERT INTO Movimiento (Tipo, Articulo, Orden, Destino, Operario, OperarioAprox, Usuario)
        VALUES ('UBICAR', @Articulo, @Orden, @UbicacionId, @Operario, @Aproximado, @Cuenta);
        """;

    public const string Retirar = """
        INSERT INTO Movimiento (Tipo, Articulo, Orden, Origen, Operario, OperarioAprox, Usuario)
        SELECT 'RETIRAR', Articulo, Orden, UbicacionId, @Operario, @Aproximado, @Cuenta
        FROM Stock WHERE Id = @existenciaId AND UbicacionId = @origenId;
        DELETE FROM Stock WHERE Id = @existenciaId AND UbicacionId = @origenId;
        """;

    public const string Mover = """
        INSERT INTO Movimiento (Tipo, Articulo, Orden, Origen, Destino, Operario, OperarioAprox, Usuario)
        SELECT 'MOVER', Articulo, Orden, UbicacionId, @destinoId, @Operario, @Aproximado, @Cuenta
        FROM Stock WHERE Id = @existenciaId AND UbicacionId = @origenId;
        UPDATE Stock SET UbicacionId = @destinoId WHERE Id = @existenciaId AND UbicacionId = @origenId;
        """;
}
