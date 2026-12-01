namespace Wms.Servidor.Sql;

public static class ConsultasInventario
{
    /// <summary>Le falta el WHERE, que añade quien la usa.</summary>
    public const string Existencias = """
        SELECT s.Id, s.UbicacionId, s.Articulo, s.Orden, s.Cantidad, s.Coste AS CosteUnitario,
               o.Nombre AS Operario, s.Fecha AS UbicadoEn
        FROM Stock s
        LEFT JOIN Operario o ON o.Numero = s.Operario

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
               o.Nombre AS Operario, m.Usuario AS Cuenta
        FROM Movimiento m
        LEFT JOIN Ubicacion uo ON uo.Id = m.Origen
        LEFT JOIN Ubicacion ud ON ud.Id = m.Destino
        LEFT JOIN Operario  o  ON o.Numero = m.Operario
        ORDER BY m.Id DESC
        LIMIT @cuantos
        """;
}
