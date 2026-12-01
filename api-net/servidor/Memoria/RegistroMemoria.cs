using Wms.Servidor.Fabrica;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Memoria;

public static class RegistroMemoria
{
    /// <summary>Usa el almacén en memoria como origen de datos (solo desarrollo y pruebas).</summary>
    public static void AddDatosEnMemoria(this IServiceCollection servicios, IHostEnvironment entorno, IConfiguration configuracion)
    {
        var almacen = new AlmacenMemoria();
        CargaFabrica.Cargar(almacen, CatalogoFabrica.Ruta(entorno));
        DatosDePrueba.Cargar(almacen, configuracion["Datos:GrupoDesarrollo"] ?? "");

        servicios.AddSingleton(almacen);
        servicios.AddSingleton<IFabrica, FabricaMemoria>();
        servicios.AddSingleton<IInventario, InventarioMemoria>();
        servicios.AddSingleton<ITrabajo, TrabajoMemoria>();
        servicios.AddSingleton<IRecogidas, RecogidasMemoria>();
        servicios.AddSingleton<IAlertas, AlertasMemoria>();
        servicios.AddSingleton<ISuministros, SuministrosMemoria>();
    }
}
