using Wms.Compartido;

namespace Wms.Servidor.Datos;

/// <summary>Quién hace una operación: la cuenta de Windows y, en kiosko, el operario.</summary>
public record Autor(string Cuenta, int? OperarioNumero);

/// <summary>Lo que el servidor necesita saber de un hueco para validar una operación.</summary>
public record HuecoDetalle
{
    public int Id { get; init; }
    public string Codigo { get; init; } = "";
    public string Estanteria { get; init; } = "";
    public string SeccionCodigo { get; init; } = "";
    public bool EsReproceso { get; init; }
}

public record GrupoSeccion
{
    public string GrupoAD { get; init; } = "";
    public string SeccionCodigo { get; init; } = "";
}

/// <summary>Catálogo de la fábrica. Solo lectura: la app no lo modifica.</summary>
public interface IFabrica
{
    Task<IReadOnlyList<Estanteria>> Estanterias();
    Task<IReadOnlyList<Hueco>> Huecos(string estanteria);
    Task<HuecoDetalle?> Hueco(int id);
    Task<IReadOnlyList<GrupoSeccion>> GruposSeccion();
    Task<Operario?> Operario(int numero);
}
