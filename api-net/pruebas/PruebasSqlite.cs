using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting.Internal;
using Microsoft.Extensions.Logging.Abstractions;
using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Fabrica;
using Wms.Servidor.Sql;

namespace Wms.Pruebas;

/// <summary>La capa de datos contra un fichero SQLite de verdad, en una carpeta temporal.</summary>
public sealed class PruebasSqlite : IAsyncLifetime
{
    private readonly string _carpeta = Path.Combine(Path.GetTempPath(), "wms-prueba-" + Guid.NewGuid().ToString("N"));
    private readonly CatalogoFabrica _catalogo = new(Path.Combine(AppContext.BaseDirectory, "fabrica.json"));
    private BaseDatos _bd = null!;

    public async Task InitializeAsync()
    {
        var configuracion = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:Wms"] = $"Data Source={Path.Combine(_carpeta, "wms.db")}",
        }).Build();
        _bd = new BaseDatos(configuracion, new HostingEnvironment { ContentRootPath = _carpeta });
        await Iniciar();
    }

    public Task DisposeAsync()
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        Directory.Delete(_carpeta, recursive: true);
        return Task.CompletedTask;
    }

    private Task Iniciar() =>
        new InicioBaseDatos(_bd, _catalogo, NullLogger<InicioBaseDatos>.Instance).StartAsync(CancellationToken.None);

    private Task<int> IdHueco(string estanteria, string codigo) => _bd.Uno<int>(
        "SELECT Id FROM Ubicacion WHERE Estanteria = @estanteria AND Codigo = @codigo", new { estanteria, codigo });

    [Fact]
    public async Task Arranque_carga_460_huecos_y_repetirlo_no_duplica()
    {
        await Iniciar();
        Assert.Equal(460, await _bd.Uno<int>("SELECT COUNT(*) FROM Ubicacion WHERE Activa = 1"));
        var tipos = (await _bd.Lista<(string Tipo, long N)>("SELECT Tipo, COUNT(*) FROM Ubicacion GROUP BY Tipo"))
            .ToDictionary(t => t.Tipo, t => t.N);
        Assert.Equal(new Dictionary<string, long>
        {
            ["NORMAL"] = 404, ["URGENTE"] = 20, ["REPROCESO"] = 22, ["ALUMINIO"] = 10, ["SUELO"] = 2, ["REVISION"] = 2,
        }, tipos);
        Assert.Equal(32, await _bd.Uno<int>("SELECT COUNT(*) FROM Ubicacion WHERE Estanteria IN ('MT1', 'MT2')"));
    }

    [Fact]
    public async Task Ubicar_mover_y_retirar_dejan_su_historico()
    {
        var inventario = new InventarioSql(_bd);
        var autor = new Autor("PRUEBA\\usuario", null);
        var (origen, destino) = (await IdHueco("SOL", "001"), await IdHueco("SOL", "002"));

        await inventario.Ubicar(new PeticionUbicar { UbicacionId = origen, Articulo = "9118-01", Orden = "OF26-08158" }, autor);
        var stock = Assert.Single(await inventario.EnHueco(origen));
        Assert.Equal(DateTime.Today, stock.UbicadoEn.Date);

        await inventario.Mover(stock.Id, destino, autor);
        Assert.Equal(destino, Assert.Single(await inventario.Buscar("9118")).UbicacionId);
        await inventario.Retirar(stock.Id, autor);

        Assert.Empty(await inventario.Buscar("9118"));
        var historico = await inventario.Movimientos(10);
        Assert.Equal(["RETIRAR", "MOVER", "UBICAR"], historico.Select(m => m.Tipo));
        Assert.Equal("SOL 001", historico[1].Origen);
        await Assert.ThrowsAnyAsync<Exception>(() => _bd.Ejecutar("DELETE FROM Movimiento"));
    }

    [Fact]
    public async Task Buscar_trata_el_porcentaje_como_texto()
    {
        var inventario = new InventarioSql(_bd);
        await inventario.Ubicar(new PeticionUbicar { UbicacionId = await IdHueco("SOL", "001"), Articulo = "ABC" },
            new Autor("PRUEBA\\usuario", null));
        Assert.Empty(await inventario.Buscar("%"));
        Assert.Single(await inventario.Buscar("abc"));
    }

    [Fact]
    public async Task Solo_hay_una_alerta_abierta_por_articulo_y_orden()
    {
        var alertas = new AlertasSql(_bd);
        await alertas.Guardar(new PeticionAlerta { Texto = "Urgente", Articulo = "A1", Orden = "OF1" }, "u");
        await alertas.Guardar(new PeticionAlerta { Texto = "Muy urgente", Articulo = "A1", Orden = "OF1" }, "u");
        var alerta = Assert.Single(await alertas.Abiertas());
        Assert.Equal("Muy urgente", alerta.Texto);
        Assert.True(await alertas.Resolver(alerta.Id, "u"));
        Assert.Empty(await alertas.Abiertas());
    }
}
