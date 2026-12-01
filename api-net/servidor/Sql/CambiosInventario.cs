namespace Wms.Servidor.Sql;

/// <summary>
/// Cada cambio guarda el stock y su línea de histórico juntos
/// (BaseDatos.Ejecutar abre una transacción): o se hacen las dos cosas o ninguna.
/// </summary>
public static class CambiosInventario
{
    public const string Ubicar = """
        INSERT INTO Stock (UbicacionId, Articulo, Orden, Cantidad, Coste, Operario, Usuario)
        VALUES (@UbicacionId, @Articulo, @Orden, @Cantidad, @CosteUnitario, @OperarioNumero, @Cuenta);
        INSERT INTO Movimiento (Tipo, Articulo, Orden, Destino, Operario, Usuario)
        VALUES ('UBICAR', @Articulo, @Orden, @UbicacionId, @OperarioNumero, @Cuenta);
        """;

    public const string Retirar = """
        INSERT INTO Movimiento (Tipo, Articulo, Orden, Origen, Operario, Usuario)
        SELECT 'RETIRAR', Articulo, Orden, UbicacionId, @OperarioNumero, @Cuenta
        FROM Stock WHERE Id = @existenciaId;
        DELETE FROM Stock WHERE Id = @existenciaId;
        """;

    public const string Mover = """
        INSERT INTO Movimiento (Tipo, Articulo, Orden, Origen, Destino, Operario, Usuario)
        SELECT 'MOVER', Articulo, Orden, UbicacionId, @destinoId, @OperarioNumero, @Cuenta
        FROM Stock WHERE Id = @existenciaId;
        UPDATE Stock SET UbicacionId = @destinoId WHERE Id = @existenciaId;
        """;
}
