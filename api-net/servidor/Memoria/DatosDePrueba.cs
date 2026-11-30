using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Memoria;

/// <summary>Datos inventados para poder ver la app funcionando sin base de datos.</summary>
public static class DatosDePrueba
{
    private static readonly (string Hueco, string Articulo, string Orden)[] Ubicados =
    [
        ("PRE 001", "CL34712023", "OF26-00412"),
        ("PRE 014", "TB10020045", "OF26-00388"),
        ("PRE 015", "TB10020045", "OF26-00388"),
        ("PLE 007", "CH55001200", "OF26-00501"),
        ("SOL 020", "SD77003310", "OF26-00276"),
        ("PIN SUELO", "PT90011000", "OF26-00199"),
    ];

    public static void Cargar(AlmacenMemoria almacen, string grupoDesarrollo)
    {
        almacen.Operarios.Add(new Operario { Numero = 101, Nombre = "Operario de prueba" });
        almacen.Operarios.Add(new Operario { Numero = 202, Nombre = "Carretillero de prueba" });

        // En desarrollo, el grupo indicado puede operar en todas las secciones.
        foreach (var seccion in almacen.Estanterias.Select(e => e.SeccionCodigo).Distinct())
            almacen.GruposSeccion.Add(new GrupoSeccion { GrupoAD = grupoDesarrollo, SeccionCodigo = seccion });

        foreach (var (hueco, articulo, orden) in Ubicados)
            almacen.Existencias.Add(new Existencia
            {
                Id = almacen.NuevoId(),
                UbicacionId = almacen.Huecos.First(h => h.Nombre == hueco).Hueco.Id,
                Articulo = articulo,
                Orden = orden,
                Operario = "Operario de prueba",
                UbicadoEn = DateTime.Now.AddHours(-3),
            });
    }
}
