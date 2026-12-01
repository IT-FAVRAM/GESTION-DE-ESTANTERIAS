using System.Text.Json;
using Wms.Compartido;

namespace Wms.Servidor.Fabrica;

/// <summary>Un hueco del catálogo con la estantería y la sección a las que pertenece.</summary>
public record HuecoCatalogo(Hueco Hueco, string Estanteria, string SeccionCodigo);

/// <summary>
/// La forma de la fábrica (estanterías, bloques, filas y columnas), leída de fabrica.json.
/// Es la única fuente del dibujo; la base de datos guarda una copia de los huecos para enlazar el stock.
/// </summary>
public class CatalogoFabrica
{
    private record Fichero(SeccionJson[] Secciones, EstanteriaJson[] Estanterias);
    private record SeccionJson(string Codigo, string Nombre);
    private record EstanteriaJson(string Codigo, string Nombre, string Seccion, string Tipo, BloqueJson[] Bloques);
    private record BloqueJson(string Titulo, Hueco[] Huecos);

    public IReadOnlyList<Estanteria> Estanterias { get; }
    public IReadOnlyList<HuecoCatalogo> Huecos { get; }

    public CatalogoFabrica(string ruta)
    {
        var fichero = JsonSerializer.Deserialize<Fichero>(File.ReadAllText(ruta), JsonSerializerOptions.Web)
            ?? throw new InvalidOperationException($"El catálogo de la fábrica está vacío: {ruta}");
        var secciones = fichero.Secciones.ToDictionary(s => s.Codigo, s => s.Nombre);

        Estanterias = fichero.Estanterias.Select(e => new Estanteria
        {
            Codigo = e.Codigo, Nombre = e.Nombre, Seccion = secciones[e.Seccion], SeccionCodigo = e.Seccion, Tipo = e.Tipo,
        }).ToList();

        Huecos = fichero.Estanterias
            .SelectMany(e => e.Bloques.SelectMany((bloque, i) => bloque.Huecos.Select(h =>
                new HuecoCatalogo(h with { Bloque = i + 1, TituloBloque = bloque.Titulo }, e.Codigo, e.Seccion))))
            .ToList();
    }

    public static string Ruta(IHostEnvironment entorno) =>
        Path.Combine(entorno.ContentRootPath, "Fabrica", "fabrica.json");

    /// <summary>Tipo inicial del hueco según sus marcas en el catálogo.</summary>
    public static string TipoInicial(Hueco h) =>
        h.EsUrgente ? "URGENTE" : h.EsReproceso ? "REPROCESO" : h.EsSuelo ? "SUELO" : h.EsAluminio ? "ALUMINIO" : h.EsRevision ? "REVISION" : "NORMAL";
}
