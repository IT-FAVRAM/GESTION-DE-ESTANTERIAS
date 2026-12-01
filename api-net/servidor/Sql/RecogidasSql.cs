using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Sql;

public class RecogidasSql(BaseDatos bd) : IRecogidas
{
    private const string Ahora = "strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime')";

    public Task<IReadOnlyList<Recogida>> Abiertas() => bd.Lista<Recogida>("""
        SELECT Id, Tipo, Estado, Estanteria, Articulo, Orden,
               Usuario AS SolicitadaPor, Creada AS CreadaEn
        FROM Recogida
        WHERE Estado <> 'COMPLETADA'
        ORDER BY Creada
        """);

    public Task Crear(PeticionRecogida peticion, Autor autor) => bd.Ejecutar("""
        INSERT INTO Recogida (Tipo, Estanteria, Articulo, Orden, Operario, Usuario)
        VALUES (@Tipo, @Estanteria, @Articulo, @Orden, @Operario, @Cuenta)
        """, new { peticion.Tipo, peticion.Estanteria, peticion.Articulo, peticion.Orden, autor.Operario, autor.Cuenta });

    public async Task<bool> Cambiar(int id, string estado, Autor autor) => await bd.Ejecutar($"""
        UPDATE Recogida
        SET Estado        = @estado,
            RecibidaPor   = COALESCE(RecibidaPor, @Cuenta),
            Recibida      = COALESCE(Recibida, {Ahora}),
            CompletadaPor = CASE WHEN @estado = 'COMPLETADA' THEN @Cuenta END,
            Completada    = CASE WHEN @estado = 'COMPLETADA' THEN {Ahora} END
        WHERE Id = @id AND Estado <> 'COMPLETADA'
        """, new { id, estado, autor.Cuenta }) > 0;
}
