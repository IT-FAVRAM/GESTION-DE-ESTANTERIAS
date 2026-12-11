using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting.Internal;
using Microsoft.Extensions.Logging.Abstractions;
using Wms.Servidor.Fabrica;
using Wms.Servidor.Sql;

namespace Wms.Pruebas;

/// <summary>Cada prueba trabaja con su propio fichero SQLite en una carpeta temporal, que se borra al acabar.</summary>
public abstract class BaseSqlitePrueba : IAsyncLifetime
{
    private readonly string _carpeta = Path.Combine(Path.GetTempPath(), "wms-prueba-" + Guid.NewGuid().ToString("N"));

    protected BaseDatos Bd { get; private set; } = null!;
    protected CatalogoFabrica Catalogo { get; } = new(Path.Combine(AppContext.BaseDirectory, "fabrica.json"));

    public async Task InitializeAsync()
    {
        var configuracion = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            { ["ConnectionStrings:Wms"] = $"Data Source={Path.Combine(_carpeta, "wms.db")}" }).Build();
        Bd = new BaseDatos(configuracion, new HostingEnvironment { ContentRootPath = _carpeta });
        await Iniciar();
    }

    public Task DisposeAsync()
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        Directory.Delete(_carpeta, recursive: true);
        return Task.CompletedTask;
    }

    protected Task Iniciar() =>
        new InicioBaseDatos(Bd, Catalogo, NullLogger<InicioBaseDatos>.Instance).StartAsync(CancellationToken.None);

    protected Task<int> IdHueco(string estanteria, string codigo) => Bd.Uno<int>(
        "SELECT Id FROM Ubicacion WHERE Estanteria = @estanteria AND Codigo = @codigo", new { estanteria, codigo });
}
