namespace Wms.Servidor.Sql;

public static class ConsultasInventario
{
    /// <summary>Le falta el WHERE, que añade quien la usa.</summary>
    public const string Existencias = """
        SELECT Id, UbicacionId, Articulo, Orden, Cantidad, CosteCentimos / 100.0 AS CosteUnitario,
               Operario, OperarioAprox AS OperarioAproximado, Fecha AS UbicadoEn
        FROM Stock

        """;

    /// <summary>El patrón llega con \ delante de %, _ y \ para buscarlos tal cual.</summary>
    public const string Buscar = """
        SELECT s.Articulo, s.Orden, u.Estanteria, s.UbicacionId, u.Codigo AS Ubicacion
        FROM Stock s
        JOIN Ubicacion u ON u.Id = s.UbicacionId
        WHERE s.Articulo LIKE @patron ESCAPE '\' OR s.Orden LIKE @patron ESCAPE '\'
        ORDER BY u.Estanteria, u.Codigo
        LIMIT 200
        """;

    public const string Movimientos = """
        SELECT m.Fecha, m.Tipo, m.Articulo, m.Orden,
               uo.Estanteria || ' ' || uo.Codigo AS Origen,
               ud.Estanteria || ' ' || ud.Codigo AS Destino,
               m.Operario, m.OperarioAprox AS OperarioAproximado, m.Usuario AS Cuenta
        FROM Movimiento m
        LEFT JOIN Ubicacion uo ON uo.Id = m.Origen
        LEFT JOIN Ubicacion ud ON ud.Id = m.Destino
        ORDER BY m.Id DESC
        LIMIT @cuantos
        """;
}
