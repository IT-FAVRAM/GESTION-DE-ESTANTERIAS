using Wms.Servidor.Datos;
using Wms.Servidor.Erp;
using Wms.Servidor.Fabrica;
using Wms.Servidor.Memoria;
using Wms.Servidor.Sql;

namespace Wms.Servidor;

public static class RegistroDatos
{
    /// <summary>
    /// Elige de dónde salen los datos según "Datos:Origen": "Sql" (SQLite, por defecto) o "Memoria".
    /// La memoria solo se admite fuera de producción: allí los datos se perderían al reiniciar.
    /// </summary>
    public static void AddDatosWms(this IServiceCollection servicios, IHostEnvironment entorno, IConfiguration configuracion)
    {
        if (configuracion["Datos:Origen"] != "Memoria")
        {
            servicios.AddDatosSql(entorno, configuracion);
            return;
        }

        if (entorno.IsProduction())
            throw new InvalidOperationException("El origen de datos 'Memoria' no se puede usar en producción.");

        servicios.AddDatosEnMemoria(entorno, configuracion);
    }

    private static void AddDatosSql(this IServiceCollection servicios, IHostEnvironment entorno, IConfiguration configuracion)
    {
        servicios.AddSingleton(new CatalogoFabrica(CatalogoFabrica.Ruta(entorno)));
        servicios.AddSingleton<BaseDatos>();
        servicios.AddHostedService<InicioBaseDatos>();
        servicios.AddHostedService<CopiaNocturna>();

        // Los operarios salen de los fichajes de Solmicro; sin cadena de conexión al ERP no se rellenan.
        if (string.IsNullOrEmpty(configuracion.GetConnectionString("Erp")))
            servicios.AddSingleton<ILectorFichajes, LectorNulo>();
        else
            servicios.AddSingleton<ILectorFichajes, LectorFichajes>();
        servicios.AddSingleton<ActualizaTrabajo>();
        servicios.AddHostedService<SincronizaTrabajo>();
        servicios.AddSingleton<ITrabajo, TrabajoSql>();
        servicios.AddSingleton<IFabrica, FabricaSql>();
        servicios.AddSingleton<IInventario, InventarioSql>();
        servicios.AddSingleton<IRecogidas, RecogidasSql>();
        servicios.AddSingleton<IAlertas, AlertasSql>();
        servicios.AddSingleton<ISuministros, SuministrosSql>();
    }
}
