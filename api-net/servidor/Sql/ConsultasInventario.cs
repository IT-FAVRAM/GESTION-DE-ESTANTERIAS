namespace Wms.Servidor.Sql;

public static class ConsultasInventario
{
    /// <summary>Le falta el WHERE, que añade quien la usa.</summary>
    public const string Existencias = """
        SELECT e.Id, e.UbicacionId, e.ArticuloCodigo AS Articulo, e.OrdenFabricacion AS Orden,
               e.Cantidad, e.CosteUnitario, o.Nombre AS Operario, e.UbicadoEn
        FROM wms.Existencia e
        LEFT JOIN wms.Operario o ON o.Numero = e.OperarioNumero

        """;

    public const string Buscar = """
        SELECT ArticuloCodigo AS Articulo, OrdenFabricacion AS Orden, Estanteria, UbicacionId, Ubicacion
        FROM wms.LocalizacionArticulo
        WHERE ArticuloCodigo LIKE @patron OR OrdenFabricacion LIKE @patron
        ORDER BY Estanteria, Ubicacion
        """;

    public const string Movimientos = """
        SELECT TOP (@cuantos)
               m.Fecha, m.Tipo, m.ArticuloCodigo AS Articulo, m.OrdenFabricacion AS Orden,
               eo.Codigo + ' ' + uo.Codigo AS Origen,
               ed.Codigo + ' ' + ud.Codigo AS Destino,
               o.Nombre AS Operario, m.CuentaAD AS Cuenta
        FROM wms.Movimiento m
        LEFT JOIN wms.Ubicacion  uo ON uo.Id = m.OrigenId
        LEFT JOIN wms.Estanteria eo ON eo.Id = uo.EstanteriaId
        LEFT JOIN wms.Ubicacion  ud ON ud.Id = m.DestinoId
        LEFT JOIN wms.Estanteria ed ON ed.Id = ud.EstanteriaId
        LEFT JOIN wms.Operario   o  ON o.Numero = m.OperarioNumero
        ORDER BY m.Id DESC
        """;
}
