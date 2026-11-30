using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Seguridad;

namespace Wms.Servidor.Inventario;

public static class ValidacionUbicar
{
    private const int LargoArticulo = 40;
    private const int LargoOrden = 20;

    /// <summary>Devuelve la petición limpia y lista para guardar, o lanza el motivo del rechazo.</summary>
    public static PeticionUbicar Revisar(PeticionUbicar peticion, HuecoDetalle hueco)
    {
        var articulo = peticion.Articulo.Trim().ToUpperInvariant();
        var orden = Etiqueta.OrdenCanonica(peticion.Orden);

        if (articulo.Length is 0 or > LargoArticulo)
            throw ErrorNegocio.Invalido("Indica el código del artículo.");
        if (orden.Length > LargoOrden)
            throw ErrorNegocio.Invalido("La orden de fabricación es demasiado larga.");

        var limpia = peticion with { Articulo = articulo, Orden = orden };
        return hueco.EsReproceso ? ConReproceso(limpia) : limpia with { Cantidad = null, CosteUnitario = null };
    }

    // Los huecos de reproceso de Calidad llevan siempre cantidad, y el coste si se conoce.
    private static PeticionUbicar ConReproceso(PeticionUbicar peticion)
    {
        if (peticion.Cantidad is null or <= 0)
            throw ErrorNegocio.Invalido("En un hueco de reproceso hay que indicar la cantidad de piezas.");
        if (peticion.CosteUnitario < 0)
            throw ErrorNegocio.Invalido("El coste no puede ser negativo.");

        return peticion;
    }
}
