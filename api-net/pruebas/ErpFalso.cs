using Wms.Servidor.Erp;

namespace Wms.Pruebas;

/// <summary>Solmicro de mentira: devuelve los fichajes que la prueba le da y cuenta las consultas.</summary>
public sealed class ErpFalso : ILectorFichajes
{
    public List<Fichaje> Fichajes { get; } = [];
    public int Consultas { get; private set; }
    public bool Caido { get; set; }

    public Task<IReadOnlyList<Fichaje>> De(IReadOnlyCollection<string> ordenes, CancellationToken cancelacion)
    {
        Consultas++;
        if (Caido) throw new InvalidOperationException("ERP caido");
        return Task.FromResult<IReadOnlyList<Fichaje>>(Fichajes.Where(f => ordenes.Contains(f.Orden)).ToList());
    }

    /// <summary>Un fichaje de la OF26-00001 (Id negativo = abierto del MES; fin vacío = abierto).</summary>
    public static Fichaje Fichar(int id, string operario, DateTime inicio, DateTime? fin) => new()
    {
        Id = id, Orden = "OF26-00001", Secuencia = 30, Centro = "1722", Operacion = "30",
        Operario = operario, Inicio = inicio, Fin = fin,
    };
}
