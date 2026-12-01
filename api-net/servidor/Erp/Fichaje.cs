namespace Wms.Servidor.Erp;

/// <summary>Un fichaje de una OF en Solmicro. Fin vacío = abierto (vive en el MES); cerrado = tbOFControl.</summary>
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
