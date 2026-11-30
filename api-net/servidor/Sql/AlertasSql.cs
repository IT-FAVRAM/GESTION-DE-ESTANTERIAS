using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Sql;

public class AlertasSql(BaseDatos bd) : IAlertas
{
    public Task<IReadOnlyList<Alerta>> Abiertas() => bd.Lista<Alerta>("""
        SELECT Id, Texto, ArticuloCodigo AS Articulo, OrdenFabricacion AS Orden, CreadaPor, CreadaEn
        FROM wms.AlertaUrgente
        WHERE ResueltaEn IS NULL
        ORDER BY CreadaEn DESC
        """);

    public Task Guardar(PeticionAlerta peticion, string cuenta) => bd.Ejecutar("""
        UPDATE wms.AlertaUrgente SET Texto = @Texto, CreadaPor = @cuenta
        WHERE ArticuloCodigo = @Articulo AND OrdenFabricacion = @Orden AND ResueltaEn IS NULL;

        IF @@ROWCOUNT = 0
            INSERT INTO wms.AlertaUrgente (Texto, ArticuloCodigo, OrdenFabricacion, CreadaPor)
            VALUES (@Texto, @Articulo, @Orden, @cuenta);
        """, new { peticion.Texto, peticion.Articulo, peticion.Orden, cuenta });

    public async Task<bool> Resolver(int id, string cuenta) => await bd.Ejecutar("""
        UPDATE wms.AlertaUrgente SET ResueltaPor = @cuenta, ResueltaEn = SYSDATETIME()
        WHERE Id = @id AND ResueltaEn IS NULL
        """, new { id, cuenta }) > 0;
}
