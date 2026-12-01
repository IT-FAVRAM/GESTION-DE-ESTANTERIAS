using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Memoria;

/// <summary>Un hueco con la estantería y la sección a las que pertenece.</summary>
public record HuecoMemoria(Hueco Hueco, string Estanteria, string SeccionCodigo)
{
    public string Nombre => $"{Estanteria} {Hueco.Codigo}";
}

/// <summary>
/// Todos los datos en memoria, para desarrollar y probar sin SQL Server.
/// Se pierden al parar el servidor. No se usa en producción.
/// </summary>
public class AlmacenMemoria
{
    private int _ultimoId;

    /// <summary>Todo acceso a las listas se hace dentro de lock (Cerrojo).</summary>
    public object Cerrojo { get; } = new();

    public List<Estanteria> Estanterias { get; } = [];
    public List<HuecoMemoria> Huecos { get; } = [];
    public List<GrupoSeccion> GruposSeccion { get; } = [];
    public List<Existencia> Existencias { get; } = [];
    public List<Movimiento> Movimientos { get; } = [];
    public List<Recogida> Recogidas { get; } = [];
    public List<Alerta> Alertas { get; } = [];
    public List<Suministro> Suministros { get; } = [];

    /// <summary>Quién trabaja cada OF según Solmicro (en desarrollo y pruebas, inventado).</summary>
    public Dictionary<string, Trabajador> Trabajadores { get; } = [];

    public int NuevoId() => ++_ultimoId;

    public string NombreHueco(int id) => Huecos.First(h => h.Hueco.Id == id).Nombre;
}
