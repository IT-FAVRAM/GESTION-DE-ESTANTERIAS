using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Sql;

public class AlertasSql(BaseDatos bd) : IAlertas
{
    public Task<IReadOnlyList<Alerta>> Abiertas() => bd.Lista<Alerta>("""
        SELECT Id, Texto, Articulo, Orden, Usuario AS CreadaPor, Creada AS CreadaEn
        FROM Alerta
        WHERE Resuelta IS NULL
        ORDER BY Creada DESC
        """);

    // Una sola alerta abierta por artículo y orden: si ya existe, se cambia su texto.
    public Task Guardar(PeticionAlerta peticion, string cuenta) => bd.Ejecutar("""
        INSERT INTO Alerta (Texto, Articulo, Orden, Usuario)
        VALUES (@Texto, @Articulo, @Orden, @cuenta)
        ON CONFLICT (Articulo, Orden) WHERE Resuelta IS NULL
        DO UPDATE SET Texto = excluded.Texto, Usuario = excluded.Usuario
        """, new { peticion.Texto, peticion.Articulo, peticion.Orden, cuenta });

    public async Task<bool> Resolver(int id, string cuenta) => await bd.Ejecutar("""
        UPDATE Alerta SET ResueltaPor = @cuenta, Resuelta = strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime')
        WHERE Id = @id AND Resuelta IS NULL
        """, new { id, cuenta }) > 0;
}
