using Dapper;
using Microsoft.Data.SqlClient;

namespace Wms.Servidor.Erp;

/// <summary>Un fichaje de una OF en Solmicro (tbOFControl). Fin vacío = abierto.</summary>
public record Fichaje
{
    public int Id { get; init; }
    public string Orden { get; init; } = "";
    public int Secuencia { get; init; }
    public string Centro { get; init; } = "";
    public string Operacion { get; init; } = "";
    public string Operario { get; init; } = "";
    public DateTime Inicio { get; init; }
    public DateTime? Fin { get; init; }
}

public interface ILectorFichajes
{
    Task<IReadOnlyList<Fichaje>> De(IReadOnlyCollection<string> ordenes, CancellationToken cancelacion);
}

/// <summary>Sin cadena de conexión al ERP (desarrollo y pruebas): no hay fichajes.</summary>
public class LectorNulo : ILectorFichajes
{
    public Task<IReadOnlyList<Fichaje>> De(IReadOnlyCollection<string> ordenes, CancellationToken cancelacion) =>
        Task.FromResult<IReadOnlyList<Fichaje>>([]);
}

/// <summary>
/// Lee de Solmicro en solo lectura y sin bloquear al ERP. La cadena viene de ConnectionStrings:Erp
/// (variable de entorno ConnectionStrings__Erp), nunca del código ni de un fichero versionado.
/// </summary>
public class LectorFichajes(IConfiguration configuracion) : ILectorFichajes
{
    private const string Preparar = "SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED; SET LOCK_TIMEOUT 5000;\n";

    // Cerrados: Solmicro solo apunta el fichaje en tbOFControl al cerrarlo.
    private const string Cerrados = Preparar + """
        SELECT c.IDOFControl AS Id, c.NOrden AS Orden, c.Secuencia, c.IDCentro AS Centro, c.IDOperacion AS Operacion,
               c.IDOperario AS Operario, COALESCE(c.HoraInicio, c.FechaInicio) AS Inicio, c.HoraFin AS Fin
        FROM tbOFControl c
        WHERE c.IDOrden IN (SELECT IDOrden FROM tbOrdenFabricacion WHERE NOrden IN @ordenes)
        """;

    // Abiertos (trabajando ahora): viven en el MES. Id negativo para no chocar con los cerrados.
    // El tramo de claves recientes evita recorrer las 196.000 filas (los abiertos de verdad son de hoy).
    private const string Abiertos = Preparar + """
        SELECT -o.IDMESTurnoOFOperario AS Id, o.NOrden AS Orden, COALESCE(r.Secuencia, 0) AS Secuencia,
               t.IDCentro AS Centro, COALESCE(r.IDOperacion, '') AS Operacion, p.IDOperario AS Operario,
               o.FechaInicio AS Inicio, CAST(NULL AS datetime) AS Fin
        FROM tbMESTurnoOFOperario o
        JOIN tbMESTurnoOperario p ON p.IDMESTurnoOperario = o.IDMESTurnoOperario
        JOIN tbMESTurno t ON t.IDMESTurno = o.IDMESTurno
        JOIN tbMESTurnoOF f ON f.IDMESTurnoOF = o.IDMESTurnoOF
        LEFT JOIN tbOrdenRuta r ON r.IDOrdenRuta = f.IDOrdenRuta
        WHERE o.IDMESTurnoOFOperario >= (SELECT MAX(IDMESTurnoOFOperario) - 20000 FROM tbMESTurnoOFOperario)
          AND o.FechaFin IS NULL AND o.FechaInicio >= DATEADD(hour, -16, GETDATE()) AND o.NOrden IN @ordenes
        """;

    private readonly string _cadena = configuracion.GetConnectionString("Erp")
        ?? throw new InvalidOperationException("Falta la cadena de conexión 'Erp'.");

    public async Task<IReadOnlyList<Fichaje>> De(IReadOnlyCollection<string> ordenes, CancellationToken cancelacion)
    {
        if (ordenes.Count == 0) return [];
        await using var conexion = new SqlConnection(_cadena);
        var cerrados = await Leer(conexion, Cerrados, ordenes, cancelacion);
        var abiertos = await Leer(conexion, Abiertos, ordenes, cancelacion);
        return [.. cerrados, .. abiertos];
    }

    private static async Task<IEnumerable<Fichaje>> Leer(SqlConnection conexion, string sql,
        IReadOnlyCollection<string> ordenes, CancellationToken cancelacion) =>
        await conexion.QueryAsync<Fichaje>(new CommandDefinition(
            sql, new { ordenes }, commandTimeout: 15, cancellationToken: cancelacion));
}
