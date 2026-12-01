using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Sql;

public class SuministrosSql(BaseDatos bd) : ISuministros
{
    private const string Seleccion = """
        SELECT Id, Estanteria, Descripcion, Codigo AS CodigoBarras, Orden
        FROM Suministro

        """;

    public Task<IReadOnlyList<Suministro>> De(string estanteria) =>
        bd.Lista<Suministro>(Seleccion + "WHERE Estanteria = @estanteria ORDER BY Creado", new { estanteria });

    public Task<Suministro?> Uno(int id) =>
        bd.Uno<Suministro>(Seleccion + "WHERE Id = @id", new { id });

    public Task Anadir(string estanteria, PeticionSuministro peticion, string cuenta) => bd.Ejecutar("""
        INSERT INTO Suministro (Estanteria, Descripcion, Codigo, Orden, Usuario)
        VALUES (@estanteria, @Descripcion, @CodigoBarras, @Orden, @cuenta)
        """, new { estanteria, peticion.Descripcion, peticion.CodigoBarras, peticion.Orden, cuenta });

    public Task Quitar(int id) => bd.Ejecutar("DELETE FROM Suministro WHERE Id = @id", new { id });
}
