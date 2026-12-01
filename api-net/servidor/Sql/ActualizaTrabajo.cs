using Wms.Servidor.Erp;

namespace Wms.Servidor.Sql;

/// <summary>Copia a la tabla Trabajo los fichajes de Solmicro de unas OF (solo lee del ERP).</summary>
public class ActualizaTrabajo(BaseDatos bd, ILectorFichajes lector)
{
    private const int OrdenesPorConsulta = 100;
    private const string Guardar = """
        INSERT INTO Trabajo (Id, Orden, Secuencia, Centro, Operacion, Operario, Inicio, Fin, Leido)
        VALUES (@Id, @Orden, @Secuencia, @Centro, @Operacion, @Operario, @Inicio, @Fin, @Leido)
        """;

    public static string Texto(DateTime fecha) => fecha.ToString("yyyy-MM-ddTHH:mm:ss");

    /// <summary>Si un lote falla se sigue con los demás y al final se lanza el primer error.</summary>
    public async Task Actualizar(IEnumerable<string> ordenes, CancellationToken cancelacion = default)
    {
        Exception? fallo = null;
        foreach (var grupo in ordenes.Distinct().Chunk(OrdenesPorConsulta))
        {
            try { await ActualizarLote(grupo, cancelacion); }
            catch (Exception error) when (error is not OperationCanceledException) { fallo ??= error; }
        }
        if (fallo is not null) throw fallo;
    }

    // Lo que Solmicro devuelve de una OF sustituye a lo guardado de esa OF, en una sola transacción:
    // un abierto que se cerró, o un fichaje que Solmicro deshizo, no se quedan colgados.
    private async Task ActualizarLote(string[] grupo, CancellationToken cancelacion)
    {
        var fichajes = await lector.De(grupo, cancelacion);
        var conFichajes = fichajes.Select(f => f.Orden).Distinct().ToArray();
        if (conFichajes.Length == 0) return;

        var ahora = Texto(DateTime.Now);
        await bd.EjecutarJuntas(
            ("DELETE FROM Trabajo WHERE Orden IN @conFichajes", new { conFichajes }),
            (Guardar, fichajes.Select(f => new
            {
                f.Id, f.Orden, f.Secuencia, f.Centro, f.Operacion, Operario = f.Operario.Trim(),
                Inicio = Texto(f.Inicio), Fin = f.Fin is null ? null : Texto(f.Fin.Value), Leido = ahora,
            }).ToList()));
    }
}
