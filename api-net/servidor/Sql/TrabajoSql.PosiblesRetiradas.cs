using Wms.Compartido;

namespace Wms.Servidor.Sql;

public partial class TrabajoSql
{
    // Un artículo que sigue en su hueco, pero la OF se fichó después de ubicarlo: puede que se lo llevaran.
    // Se mira solo el último fichaje de la OF (con desempate por Id) y debe ser posterior a la ubicación.
    public Task<IReadOnlyList<PosibleRetirada>> PosiblesRetiradas() => bd.Lista<PosibleRetirada>("""
        SELECT s.Id AS ExistenciaId, s.Articulo, s.Orden, u.Estanteria || ' ' || u.Codigo AS Hueco,
               s.Fecha AS UbicadoEn, t.Operario, t.Operacion, t.Centro, t.Inicio AS FichadoEn
        FROM Stock s
        JOIN Ubicacion u ON u.Id = s.UbicacionId
        JOIN Trabajo t ON t.Id = (SELECT t2.Id FROM Trabajo t2 WHERE t2.Orden = s.Orden
                                  ORDER BY t2.Inicio DESC, t2.Id DESC LIMIT 1)
        WHERE s.Orden <> '' AND t.Inicio > s.Fecha
        ORDER BY t.Inicio DESC
        LIMIT 200
        """);
}
