using Wms.Servidor.Fabrica;

namespace Wms.Servidor.Memoria;

/// <summary>Rellena el almacén en memoria con la fábrica descrita en fabrica.json.</summary>
public static class CargaFabrica
{
    public static void Cargar(AlmacenMemoria almacen, string ruta)
    {
        var catalogo = new CatalogoFabrica(ruta);
        almacen.Estanterias.AddRange(catalogo.Estanterias);
        foreach (var h in catalogo.Huecos)
            almacen.Huecos.Add(new HuecoMemoria(h.Hueco with { Id = almacen.NuevoId() }, h.Estanteria, h.SeccionCodigo));
    }
}
