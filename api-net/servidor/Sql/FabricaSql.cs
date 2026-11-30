using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Sql;

public class FabricaSql(BaseDatos bd) : IFabrica
{
    public Task<IReadOnlyList<Estanteria>> Estanterias() => bd.Lista<Estanteria>("""
        SELECT e.Codigo, e.Nombre, s.Nombre AS Seccion, s.Codigo AS SeccionCodigo, e.Tipo
        FROM wms.Estanteria e
        JOIN wms.Seccion s ON s.Id = e.SeccionId
        WHERE e.Activa = 1
        ORDER BY s.Nombre, e.Nombre
        """);

    public Task<IReadOnlyList<Hueco>> Huecos(string estanteria) => bd.Lista<Hueco>("""
        SELECT u.Id, b.Orden AS Bloque, b.Titulo AS TituloBloque, u.Codigo, u.Fila, u.Columna,
               o.Ocupada, u.EsUrgente, u.EsSuelo, u.EsReproceso
        FROM wms.Ubicacion u
        JOIN wms.Estanteria e ON e.Id = u.EstanteriaId
        JOIN wms.Bloque b ON b.Id = u.BloqueId
        JOIN wms.OcupacionUbicacion o ON o.UbicacionId = u.Id
        WHERE e.Codigo = @estanteria
        ORDER BY b.Orden, u.Fila, u.Columna
        """, new { estanteria });

    public Task<HuecoDetalle?> Hueco(int id) => bd.Uno<HuecoDetalle>("""
        SELECT u.Id, u.Codigo, e.Codigo AS Estanteria, s.Codigo AS SeccionCodigo, u.EsReproceso
        FROM wms.Ubicacion u
        JOIN wms.Estanteria e ON e.Id = u.EstanteriaId
        JOIN wms.Seccion s ON s.Id = e.SeccionId
        WHERE u.Id = @id AND u.Activa = 1
        """, new { id });

    public Task<IReadOnlyList<GrupoSeccion>> GruposSeccion() => bd.Lista<GrupoSeccion>("""
        SELECT g.GrupoAD, s.Codigo AS SeccionCodigo
        FROM wms.GrupoSeccion g
        JOIN wms.Seccion s ON s.Id = g.SeccionId
        """);

    public Task<Operario?> Operario(int numero) => bd.Uno<Operario>(
        "SELECT Numero, Nombre FROM wms.Operario WHERE Numero = @numero AND Activo = 1", new { numero });
}
