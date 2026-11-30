using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Sql;

public class RecogidasSql(BaseDatos bd) : IRecogidas
{
    public Task<IReadOnlyList<Recogida>> Abiertas() => bd.Lista<Recogida>("""
        SELECT r.Id, r.Tipo, r.Estado, e.Codigo AS Estanteria,
               r.ArticuloCodigo AS Articulo, r.OrdenFabricacion AS Orden,
               COALESCE(o.Nombre, r.CuentaAD) AS SolicitadaPor, r.CreadaEn
        FROM wms.SolicitudRecogida r
        JOIN wms.Estanteria e ON e.Id = r.EstanteriaId
        LEFT JOIN wms.Operario o ON o.Numero = r.SolicitadaPor
        WHERE r.Estado <> 'COMPLETADA'
        ORDER BY r.CreadaEn
        """);

    public Task Crear(PeticionRecogida peticion, Autor autor) => bd.Ejecutar("""
        INSERT INTO wms.SolicitudRecogida (Tipo, EstanteriaId, ArticuloCodigo, OrdenFabricacion, SolicitadaPor, CuentaAD)
        SELECT @Tipo, e.Id, @Articulo, @Orden, @OperarioNumero, @Cuenta
        FROM wms.Estanteria e WHERE e.Codigo = @Estanteria
        """, new { peticion.Tipo, peticion.Estanteria, peticion.Articulo, peticion.Orden, autor.OperarioNumero, autor.Cuenta });

    public async Task<bool> Cambiar(int id, string estado, Autor autor) => await bd.Ejecutar("""
        UPDATE wms.SolicitudRecogida
        SET Estado        = @estado,
            RecibidaEn    = COALESCE(RecibidaEn, SYSDATETIME()),
            CompletadaEn  = CASE WHEN @estado = 'COMPLETADA' THEN SYSDATETIME() END,
            CompletadaPor = CASE WHEN @estado = 'COMPLETADA' THEN @OperarioNumero END
        WHERE Id = @id
        """, new { id, estado, autor.OperarioNumero }) > 0;
}
