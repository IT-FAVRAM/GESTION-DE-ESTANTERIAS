using Wms.Servidor.Datos;
using Wms.Servidor.Memoria;
using Wms.Servidor.Sql;

namespace Wms.Servidor;

public static class RegistroDatos
{
    /// <summary>
    /// Elige de dónde salen los datos según "Datos:Origen": "Sql" (por defecto) o "Memoria".
    /// La memoria solo se admite fuera de producción: allí los datos se perderían al reiniciar.
    /// </summary>
    public static void AddDatosWms(this IServiceCollection servicios, IHostEnvironment entorno, IConfiguration configuracion)
    {
        if (configuracion["Datos:Origen"] != "Memoria")
        {
            servicios.AddDatosSql();
            return;
        }

        if (entorno.IsProduction())
            throw new InvalidOperationException("El origen de datos 'Memoria' no se puede usar en producción.");

        servicios.AddDatosEnMemoria(entorno, configuracion);
    }

    private static void AddDatosSql(this IServiceCollection servicios)
    {
        servicios.AddSingleton<BaseDatos>();
        servicios.AddSingleton<IFabrica, FabricaSql>();
        servicios.AddSingleton<IInventario, InventarioSql>();
        servicios.AddSingleton<IRecogidas, RecogidasSql>();
        servicios.AddSingleton<IAlertas, AlertasSql>();
        servicios.AddSingleton<ISuministros, SuministrosSql>();
    }
}
