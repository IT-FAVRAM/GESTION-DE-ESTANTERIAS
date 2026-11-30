namespace Wms.Compartido;

public record PeticionUbicar
{
    public int UbicacionId { get; init; }
    public string Articulo { get; init; } = "";
    public string Orden { get; init; } = "";
    public int? Cantidad { get; init; }
    public decimal? CosteUnitario { get; init; }
    public int? OperarioNumero { get; init; }
}

public record PeticionRetirar
{
    public int ExistenciaId { get; init; }
    public int? OperarioNumero { get; init; }
}

public record PeticionMover
{
    public int ExistenciaId { get; init; }
    public int DestinoId { get; init; }
    public int? OperarioNumero { get; init; }
}

public record PeticionRecogida
{
    public string Tipo { get; init; } = TiposRecogida.Recoger;
    public string Estanteria { get; init; } = "";
    public string? Articulo { get; init; }
    public string? Orden { get; init; }
    public int? OperarioNumero { get; init; }
}

public record PeticionAlerta
{
    public string Texto { get; init; } = "";
    public string Articulo { get; init; } = "";
    public string Orden { get; init; } = "";
}

public record PeticionSuministro
{
    public string Descripcion { get; init; } = "";
    public string? CodigoBarras { get; init; }
    public string? Orden { get; init; }
}
