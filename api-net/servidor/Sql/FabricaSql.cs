using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Fabrica;

namespace Wms.Servidor.Sql;

public class FabricaSql(BaseDatos bd, CatalogoFabrica catalogo) : IFabrica
{
    public Task<IReadOnlyList<Estanteria>> Estanterias() => Task.FromResult<IReadOnlyList<Estanteria>>(
        catalogo.Estanterias.OrderBy(e => e.Seccion).ThenBy(e => e.Nombre).ToList());

    public Task<IReadOnlyList<Hueco>> Huecos(string estanteria) => bd.Lista<Hueco>("""
        SELECT u.Id, u.Bloque, u.TituloBloque, u.Codigo, u.Fila, u.Columna,
               EXISTS (SELECT 1 FROM Stock s WHERE s.UbicacionId = u.Id) AS Ocupada,
               u.Tipo = 'URGENTE' AS EsUrgente, u.Tipo = 'SUELO' AS EsSuelo, u.Tipo = 'REPROCESO' AS EsReproceso,
               u.Tipo = 'ALUMINIO' AS EsAluminio, u.Tipo = 'REVISION' AS EsRevision
        FROM Ubicacion u
        WHERE u.Estanteria = @estanteria AND u.Activa = 1
        ORDER BY u.Bloque, u.Fila, u.Columna
        """, new { estanteria });

    public Task<HuecoDetalle?> Hueco(int id) => bd.Uno<HuecoDetalle>("""
        SELECT Id, Codigo, Estanteria, Seccion AS SeccionCodigo, Tipo = 'REPROCESO' AS EsReproceso
        FROM Ubicacion
        WHERE Id = @id AND Activa = 1
        """, new { id });

    public Task<IReadOnlyList<GrupoSeccion>> GruposSeccion() =>
        bd.Lista<GrupoSeccion>("SELECT GrupoAD, Seccion AS SeccionCodigo FROM Permiso");

    public Task<Operario?> Operario(int numero) => bd.Uno<Operario>(
        "SELECT Numero, Nombre FROM Operario WHERE Numero = @numero AND Activo = 1", new { numero });
}
