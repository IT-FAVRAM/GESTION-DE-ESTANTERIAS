using Microsoft.Extensions.Configuration;
using Wms.Servidor.Erp;

namespace Wms.Pruebas;

/// <summary>
/// Prueba contra el Solmicro real (solo lectura). Solo se ejecuta si existe la variable de entorno
/// ConnectionStrings__Erp; sin ella pasa sin hacer nada.
/// </summary>
public class PruebasErpReal
{
    [Fact]
    public async Task Lee_fichajes_cerrados_de_una_OF_real_sin_errores()
    {
        var cadena = Environment.GetEnvironmentVariable("ConnectionStrings__Erp");
        if (string.IsNullOrEmpty(cadena)) return;

        var configuracion = new ConfigurationBuilder().AddInMemoryCollection(
            new Dictionary<string, string?> { ["ConnectionStrings:Erp"] = cadena }).Build();
        var lector = new LectorFichajes(configuracion);

        var fichajes = await lector.De(["OF26-08158", "OF26-08965"], CancellationToken.None);

        Assert.Contains(fichajes, f => f.Orden == "OF26-08158" && f.Id > 0 && f.Fin is not null && f.Operario.Trim().Length > 0);
        Assert.DoesNotContain(fichajes, f => f.Operario.Trim().Length == 0);
        Assert.All(fichajes.Where(f => f.Id < 0), f => Assert.Null(f.Fin));
    }
}
