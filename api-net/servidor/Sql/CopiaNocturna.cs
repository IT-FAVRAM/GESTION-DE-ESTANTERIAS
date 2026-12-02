namespace Wms.Servidor.Sql;

/// <summary>
/// Cada noche copia wms.db a "Copia:Carpeta" (mejor otro disco o equipo). Sin carpeta configurada no hace nada y avisa.
/// "Copia:Hora" (HH:mm, por defecto 02:00) y "Copia:Dias" (cuántos días guardar, por defecto 14).
/// </summary>
public class CopiaNocturna(BaseDatos bd, IConfiguration configuracion, ILogger<CopiaNocturna> registro) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken parada)
    {
        var carpeta = configuracion["Copia:Carpeta"];
        if (string.IsNullOrWhiteSpace(carpeta))
        {
            registro.LogWarning("Sin 'Copia:Carpeta': no se hacen copias de seguridad de wms.db.");
            return;
        }
        var hora = TimeSpan.TryParse(configuracion["Copia:Hora"], out var h) ? h : TimeSpan.FromHours(2);
        var dias = Math.Clamp(configuracion.GetValue("Copia:Dias", 14), 1, 365);

        while (!parada.IsCancellationRequested)
        {
            await Task.Delay(HastaLaProxima(hora, DateTime.Now), parada);
            try
            {
                var fichero = await CopiaSeguridad.Hacer(bd, carpeta, dias, DateTime.Now);
                registro.LogInformation("Copia de seguridad hecha: {Fichero}", Path.GetFileName(fichero));
            }
            catch (Exception error) when (error is not OperationCanceledException)
            {
                registro.LogError("No se pudo hacer la copia de seguridad: {Tipo}: {Mensaje}", error.GetType().Name, error.Message);
            }
        }
    }

    public static TimeSpan HastaLaProxima(TimeSpan hora, DateTime ahora)
    {
        var proxima = ahora.Date + hora;
        return proxima > ahora ? proxima - ahora : proxima.AddDays(1) - ahora;
    }
}
