namespace Wms.Compartido;

public static class TiposRecogida
{
    public const string Recoger = "RECOGER";
    public const string Traer = "TRAER";
    public const string Recepcion = "RECEPCION";
    public const string BajarMaterial = "BAJAR_MATERIAL";

    public static readonly string[] Todos = [Recoger, Traer, Recepcion, BajarMaterial];
}

public static class EstadosRecogida
{
    public const string Pendiente = "PENDIENTE";
    public const string Recibida = "RECIBIDA";
    public const string Completada = "COMPLETADA";
}

/// <summary>Aviso al carretillero.</summary>
public record Recogida
{
    public int Id { get; init; }
    public string Tipo { get; init; } = "";
    public string Estado { get; init; } = "";
    public string Estanteria { get; init; } = "";
    public string? Articulo { get; init; }
    public string? Orden { get; init; }
    public string? SolicitadaPor { get; init; }
    public DateTime CreadaEn { get; init; }
}

public record Alerta
{
    public int Id { get; init; }
    public string Texto { get; init; } = "";
    public string Articulo { get; init; } = "";
    public string Orden { get; init; } = "";
    public string CreadaPor { get; init; } = "";
    public DateTime CreadaEn { get; init; }
}

public record Suministro
{
    public int Id { get; init; }
    public string Estanteria { get; init; } = "";
    public string Descripcion { get; init; } = "";
    public string? CodigoBarras { get; init; }
    public string? Orden { get; init; }
}

/// <summary>Artículo que el ERP asocia a una orden de fabricación.</summary>
public record ArticuloErp(string Codigo, string? Operacion);
