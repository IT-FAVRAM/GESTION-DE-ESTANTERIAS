namespace Wms.Compartido;

/// <summary>Un artículo que sigue en el hueco aunque alguien fichó la OF después de ubicarlo: puede que se lo llevaran.</summary>
public record PosibleRetirada
{
    public int ExistenciaId { get; init; }
    public string Articulo { get; init; } = "";
    public string Orden { get; init; } = "";
    public string Hueco { get; init; } = "";
    public DateTime UbicadoEn { get; init; }
    public string Operario { get; init; } = "";
    public string Operacion { get; init; } = "";
    public string Centro { get; init; } = "";
    public DateTime FichadoEn { get; init; }
}
