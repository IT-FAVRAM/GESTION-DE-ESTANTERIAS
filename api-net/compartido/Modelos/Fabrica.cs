namespace Wms.Compartido;

public record Estanteria
{
    public string Codigo { get; init; } = "";
    public string Nombre { get; init; } = "";
    public string Seccion { get; init; } = "";
    public string SeccionCodigo { get; init; } = "";
    public string Tipo { get; init; } = "";
}

/// <summary>Un hueco tal como se dibuja: dónde va y si está ocupado.</summary>
public record Hueco
{
    public int Id { get; init; }
    public int Bloque { get; init; }
    public string TituloBloque { get; init; } = "";
    public string Codigo { get; init; } = "";
    public int Fila { get; init; }
    public int Columna { get; init; }
    public bool Ocupada { get; init; }
    public bool EsUrgente { get; init; }
    public bool EsSuelo { get; init; }
    public bool EsReproceso { get; init; }
    public bool EsAluminio { get; init; }
    public bool EsRevision { get; init; }
}

public record Operario
{
    public int Numero { get; init; }
    public string Nombre { get; init; } = "";
}
