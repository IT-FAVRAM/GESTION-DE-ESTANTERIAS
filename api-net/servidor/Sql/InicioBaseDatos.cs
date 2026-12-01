using Wms.Servidor.Fabrica;

namespace Wms.Servidor.Sql;

/// <summary>
/// Al arrancar: crea las tablas que falten y copia los huecos de fabrica.json (ver InicioBaseDatos.Catalogo.cs).
/// </summary>
public partial class InicioBaseDatos(BaseDatos bd, CatalogoFabrica catalogo, ILogger<InicioBaseDatos> registro) : IHostedService
{
    public async Task StartAsync(CancellationToken cancelacion)
    {
        if (catalogo.Huecos.Count == 0)
            throw new InvalidOperationException("fabrica.json no tiene huecos: no se arranca para no desactivar la fábrica.");
        Directory.CreateDirectory(Path.GetDirectoryName(bd.Ruta)!);
        await bd.ActivarWal();

        // Una base del esquema anterior (operario numérico) no se migra sola: mejor parar que fallar a medias.
        var antiguo = await bd.Uno<int>("SELECT COUNT(*) FROM pragma_table_info('Stock') WHERE name = 'Operario' AND type = 'INTEGER'");
        if (antiguo > 0)
            throw new InvalidOperationException("La base wms.db es de un esquema anterior: haz copia (VACUUM INTO) y migra o bórrala.");

        using var lector = new StreamReader(typeof(InicioBaseDatos).Assembly
            .GetManifestResourceStream("Wms.Servidor.Sql.Esquema.sql")!);
        await bd.Ejecutar(await lector.ReadToEndAsync(cancelacion));
        await CopiarCatalogo();
    }

    public Task StopAsync(CancellationToken cancelacion) => Task.CompletedTask;
}
