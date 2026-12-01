namespace Wms.Servidor.Sql;

/// <summary>Cada pocos minutos refresca los fichajes de las OF que hay en las estanterías.</summary>
public class SincronizaTrabajo(BaseDatos bd, ActualizaTrabajo actualiza, IConfiguration configuracion,
    ILogger<SincronizaTrabajo> registro) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken parada)
    {
        if (string.IsNullOrEmpty(configuracion.GetConnectionString("Erp")))
        {
            registro.LogWarning("Sin conexión al ERP ('ConnectionStrings:Erp'): los operarios no se rellenan.");
            return;
        }
        var minutos = Math.Clamp(configuracion.GetValue("Erp:MinutosSincronizacion", 5), 1, 60);
        while (!parada.IsCancellationRequested)
        {
            try { await Sincronizar(parada); }
            catch (Exception error) when (error is not OperationCanceledException)
            {
                registro.LogWarning("No se pudo leer Solmicro: {Tipo}. Se reintenta en {Minutos} min.", error.GetType().Name, minutos);
            }
            await Task.Delay(TimeSpan.FromMinutes(minutos), parada);
        }
    }

    private async Task Sincronizar(CancellationToken parada)
    {
        var ordenes = await bd.Lista<string>("SELECT DISTINCT Orden FROM Stock WHERE Orden <> ''");
        await actualiza.Actualizar(ordenes, parada);
        await bd.Ejecutar("""
            DELETE FROM Trabajo WHERE Orden NOT IN (SELECT Orden FROM Stock)
              AND Leido < strftime('%Y-%m-%dT%H:%M:%S', 'now', 'localtime', '-90 days')
            """);
    }
}
