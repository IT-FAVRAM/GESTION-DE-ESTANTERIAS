using System.Text.Json;
using Wms.Compartido;

namespace Wms.Servidor.Memoria;

/// <summary>Rellena el almacén en memoria con la fábrica descrita en fabrica.json.</summary>
public static class CargaFabrica
{
    private record Fichero(SeccionJson[] Secciones, EstanteriaJson[] Estanterias);
    private record SeccionJson(string Codigo, string Nombre);
    private record EstanteriaJson(string Codigo, string Nombre, string Seccion, string Tipo, BloqueJson[] Bloques);
    private record BloqueJson(string Titulo, Hueco[] Huecos);

    public static void Cargar(AlmacenMemoria almacen, string ruta)
    {
        var fichero = JsonSerializer.Deserialize<Fichero>(File.ReadAllText(ruta), JsonSerializerOptions.Web)!;
        var secciones = fichero.Secciones.ToDictionary(s => s.Codigo, s => s.Nombre);

        foreach (var estanteria in fichero.Estanterias)
        {
            almacen.Estanterias.Add(new Estanteria
            {
                Codigo = estanteria.Codigo,
                Nombre = estanteria.Nombre,
                Seccion = secciones[estanteria.Seccion],
                SeccionCodigo = estanteria.Seccion,
                Tipo = estanteria.Tipo,
            });
            CargarHuecos(almacen, estanteria);
        }
    }

    private static void CargarHuecos(AlmacenMemoria almacen, EstanteriaJson estanteria)
    {
        for (var bloque = 0; bloque < estanteria.Bloques.Length; bloque++)
        {
            var (titulo, huecos) = estanteria.Bloques[bloque];
            foreach (var hueco in huecos)
            {
                var completo = hueco with { Id = almacen.NuevoId(), Bloque = bloque + 1, TituloBloque = titulo };
                almacen.Huecos.Add(new HuecoMemoria(completo, estanteria.Codigo, estanteria.Seccion));
            }
        }
    }
}
