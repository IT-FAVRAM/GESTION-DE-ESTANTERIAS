using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Sql;

public class RecogidasSql(BaseDatos bd) : IRecogidas
{
    private const string Ahora = "strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime')";

    public Task<IReadOnlyList<Recogida>> Abiertas() => bd.Lista<Recogida>("""
        SELECT r.Id, r.Tipo, r.Estado, r.Estanteria, r.Articulo, r.Orden,
               COALESCE(o.Nombre, r.Usuario) AS SolicitadaPor, r.Creada AS CreadaEn
        FROM Recogida r
        LEFT JOIN Operario o ON o.Numero = r.Operario
        WHERE r.Estado <> 'COMPLETADA'
        ORDER BY r.Creada
        """);

    public Task Crear(PeticionRecogida peticion, Autor autor) => bd.Ejecutar("""
        INSERT INTO Recogida (Tipo, Estanteria, Articulo, Orden, Operario, Usuario)
        VALUES (@Tipo, @Estanteria, @Articulo, @Orden, @OperarioNumero, @Cuenta)
        """, new { peticion.Tipo, peticion.Estanteria, peticion.Articulo, peticion.Orden, autor.OperarioNumero, autor.Cuenta });

    public async Task<bool> Cambiar(int id, string estado, Autor autor) => await bd.Ejecutar($"""
        UPDATE Recogida
        SET Estado       = @estado,
            Recibida     = COALESCE(Recibida, {Ahora}),
            Completada   = CASE WHEN @estado = 'COMPLETADA' THEN {Ahora} END,
            Carretillero = CASE WHEN @estado = 'COMPLETADA' THEN @OperarioNumero END
        WHERE Id = @id AND Estado <> 'COMPLETADA'
        """, new { id, estado, autor.OperarioNumero }) > 0;
}
