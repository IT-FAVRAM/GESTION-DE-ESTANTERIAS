using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Sql;

public class SuministrosSql(BaseDatos bd) : ISuministros
{
    private const string Seleccion = """
        SELECT s.Id, e.Codigo AS Estanteria, s.Descripcion, s.CodigoBarras, s.OrdenFabricacion AS Orden
        FROM wms.Suministro s
        JOIN wms.Estanteria e ON e.Id = s.EstanteriaId

        """;

    public Task<IReadOnlyList<Suministro>> De(string estanteria) =>
        bd.Lista<Suministro>(Seleccion + "WHERE e.Codigo = @estanteria ORDER BY s.CreadoEn", new { estanteria });

    public Task<Suministro?> Uno(int id) =>
        bd.Uno<Suministro>(Seleccion + "WHERE s.Id = @id", new { id });

    public Task Anadir(string estanteria, PeticionSuministro peticion, string cuenta) => bd.Ejecutar("""
        INSERT INTO wms.Suministro (EstanteriaId, Descripcion, CodigoBarras, OrdenFabricacion, CuentaAD)
        SELECT e.Id, @Descripcion, @CodigoBarras, @Orden, @cuenta
        FROM wms.Estanteria e WHERE e.Codigo = @estanteria
        """, new { estanteria, peticion.Descripcion, peticion.CodigoBarras, peticion.Orden, cuenta });

    public Task Quitar(int id) => bd.Ejecutar("DELETE FROM wms.Suministro WHERE Id = @id", new { id });
}
