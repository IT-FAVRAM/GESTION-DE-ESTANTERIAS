namespace Wms.Compartido;

/// <summary>Un artículo que está ahora mismo en un hueco.</summary>
public record Existencia
{
    public int Id { get; init; }
    public int UbicacionId { get; init; }
    public string Articulo { get; init; } = "";
    public string Orden { get; init; } = "";
    public int? Cantidad { get; init; }
    public decimal? CosteUnitario { get; init; }
    public string? Operario { get; init; }
    public bool OperarioAproximado { get; init; }
    public DateTime UbicadoEn { get; init; }
}

/// <summary>Resultado del buscador: en qué hueco está un artículo.</summary>
public record Localizacion
{
    public string Articulo { get; init; } = "";
    public string Orden { get; init; } = "";
    public string Estanteria { get; init; } = "";
    public int UbicacionId { get; init; }
    public string Ubicacion { get; init; } = "";
}

/// <summary>Una línea del histórico.</summary>
public record Movimiento
{
    public DateTime Fecha { get; init; }
    public string Tipo { get; init; } = "";
    public string Articulo { get; init; } = "";
    public string Orden { get; init; } = "";
    public string? Origen { get; init; }
    public string? Destino { get; init; }
    public string? Operario { get; init; }
    public bool OperarioAproximado { get; init; }
    public string Cuenta { get; init; } = "";
}
