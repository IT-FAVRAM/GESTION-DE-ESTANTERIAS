using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting.Internal;
using Microsoft.Extensions.Logging.Abstractions;
using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Erp;
using Wms.Servidor.Fabrica;
using Wms.Servidor.Sql;

namespace Wms.Pruebas;

/// <summary>Quién trabaja cada OF y piezas llevadas sin retirar, contra SQLite y un Solmicro falso.</summary>
public sealed class PruebasTrabajo : IAsyncLifetime
{
    private sealed class ErpFalso : ILectorFichajes
    {
        public List<Fichaje> Fichajes { get; } = [];
        public int Consultas { get; private set; }
        public bool Caido { get; set; }

        public Task<IReadOnlyList<Fichaje>> De(IReadOnlyCollection<string> ordenes, CancellationToken c)
        {
            Consultas++;
            if (Caido) throw new InvalidOperationException("ERP caido");
            return Task.FromResult<IReadOnlyList<Fichaje>>(Fichajes.Where(f => ordenes.Contains(f.Orden)).ToList());
        }
    }

    private readonly string _carpeta = Path.Combine(Path.GetTempPath(), "wms-trabajo-" + Guid.NewGuid().ToString("N"));
    private readonly ErpFalso _erp = new();
    private BaseDatos _bd = null!;
    private TrabajoSql _trabajo = null!;
    private InventarioSql _inventario = null!;

    public async Task InitializeAsync()
    {
        var configuracion = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            { ["ConnectionStrings:Wms"] = $"Data Source={Path.Combine(_carpeta, "wms.db")}" }).Build();
        _bd = new BaseDatos(configuracion, new HostingEnvironment { ContentRootPath = _carpeta });
        await new InicioBaseDatos(_bd, new CatalogoFabrica(Path.Combine(AppContext.BaseDirectory, "fabrica.json")),
            NullLogger<InicioBaseDatos>.Instance).StartAsync(CancellationToken.None);
        _trabajo = new TrabajoSql(_bd, new ActualizaTrabajo(_bd, _erp), NullLogger<TrabajoSql>.Instance);
        _inventario = new InventarioSql(_bd);
    }

    public Task DisposeAsync()
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        Directory.Delete(_carpeta, recursive: true);
        return Task.CompletedTask;
    }

    private static Fichaje Fichar(int id, string operario, DateTime inicio, DateTime? fin) =>
        new() { Id = id, Orden = "OF26-00001", Secuencia = 30, Centro = "1722", Operacion = "30", Operario = operario, Inicio = inicio, Fin = fin };

    [Fact]
    public async Task Con_un_fichaje_abierto_el_operario_es_ese_y_no_es_aproximado()
    {
        _erp.Fichajes.Add(Fichar(1, "007", DateTime.Now.AddHours(-2), null));

        var trabajador = await _trabajo.DeOrden("OF26-00001");

        Assert.Equal(new Trabajador { Operario = "007", Aproximado = false }, trabajador);
    }

    [Fact]
    public async Task Sin_fichaje_abierto_se_usa_el_ultimo_que_ficho_como_aproximado()
    {
        _erp.Fichajes.Add(Fichar(1, "031", DateTime.Now.AddDays(-2), DateTime.Now.AddDays(-2).AddHours(3)));
        _erp.Fichajes.Add(Fichar(2, "067", DateTime.Now.AddDays(-1), DateTime.Now.AddDays(-1).AddHours(3)));
        _erp.Fichajes.Add(Fichar(3, "158", DateTime.Now.AddDays(-30), null));   // abierto hace un mes: un olvido

        var trabajador = await _trabajo.DeOrden("OF26-00001");

        Assert.Equal(new Trabajador { Operario = "067", Aproximado = true }, trabajador);
    }

    [Fact]
    public async Task El_fichaje_abierto_que_se_cierra_deja_de_ser_el_operario_actual()
    {
        _erp.Fichajes.Add(Fichar(-5, "007", DateTime.Now.AddHours(-1), null));
        Assert.False((await _trabajo.DeOrden("OF26-00001"))!.Aproximado);

        _erp.Fichajes.Clear();   // en Solmicro el abierto del MES pasa a tbOFControl ya cerrado
        _erp.Fichajes.Add(Fichar(100, "007", DateTime.Now.AddHours(-1), DateTime.Now.AddMinutes(-5)));
        await new ActualizaTrabajo(_bd, _erp).Actualizar(["OF26-00001"]);

        Assert.Equal(1, await _bd.Uno<int>("SELECT COUNT(*) FROM Trabajo"));
        Assert.True((await _trabajo.DeOrden("OF26-00001"))!.Aproximado);
    }

    [Fact]
    public async Task Si_el_ERP_falla_no_se_rompe_la_operacion_y_no_se_insiste_cada_vez()
    {
        _erp.Caido = true;

        Assert.Null(await _trabajo.DeOrden("OF26-12345"));
        Assert.Null(await _trabajo.DeOrden("OF26-12345"));

        Assert.Equal(1, _erp.Consultas);   // recuerda que no hay nada y no vuelve al ERP durante unos minutos
    }

    [Fact]
    public async Task Un_texto_que_no_es_una_OF_nunca_consulta_al_ERP()
    {
        Assert.Null(await _trabajo.DeOrden("hola; DROP TABLE"));
        Assert.Equal(0, _erp.Consultas);
    }

    [Fact]
    public async Task Una_base_de_un_esquema_anterior_hace_parar_el_arranque()
    {
        await _bd.Ejecutar("DROP TABLE Stock; CREATE TABLE Stock (Id INTEGER PRIMARY KEY, Operario INTEGER) STRICT;");
        var inicio = new InicioBaseDatos(_bd, new CatalogoFabrica(Path.Combine(AppContext.BaseDirectory, "fabrica.json")),
            NullLogger<InicioBaseDatos>.Instance);

        await Assert.ThrowsAsync<InvalidOperationException>(() => inicio.StartAsync(CancellationToken.None));
    }

    [Fact]
    public async Task Una_OF_ya_leida_no_vuelve_a_consultar_al_ERP()
    {
        _erp.Fichajes.Add(Fichar(1, "007", DateTime.Now.AddHours(-1), null));
        await _trabajo.DeOrden("OF26-00001");
        await _trabajo.DeOrden("OF26-00001");

        Assert.Equal(1, _erp.Consultas);
        Assert.Null(await _trabajo.DeOrden("OF26-99999"));
    }

    [Fact]
    public async Task Ubicar_guarda_el_operario_de_Solmicro_en_stock_e_historico()
    {
        _erp.Fichajes.Add(Fichar(1, "007", DateTime.Now.AddHours(-1), null));
        var hueco = await _bd.Uno<int>("SELECT Id FROM Ubicacion WHERE Estanteria = 'SOL' AND Codigo = '001'");
        var autor = new Autor("PRUEBA\\kiosko", "007");

        await _inventario.Ubicar(new PeticionUbicar { UbicacionId = hueco, Articulo = "A1", Orden = "OF26-00001" }, autor);

        Assert.Equal("007", Assert.Single(await _inventario.EnHueco(hueco)).Operario);
        Assert.Equal("007", Assert.Single(await _inventario.Movimientos(5)).Operario);
    }

    [Fact]
    public async Task Pieza_en_el_hueco_con_la_OF_fichada_despues_se_marca_como_posible_retirada()
    {
        var hueco = await _bd.Uno<int>("SELECT Id FROM Ubicacion WHERE Estanteria = 'SOL' AND Codigo = '001'");
        await _inventario.Ubicar(new PeticionUbicar { UbicacionId = hueco, Articulo = "A1", Orden = "OF26-00001" }, new Autor("k"));
        _erp.Fichajes.Add(Fichar(1, "031", DateTime.Now.AddHours(-5), DateTime.Now.AddHours(-4)));   // antes de ubicar
        await _trabajo.DeOrden("OF26-00001");
        Assert.Empty(await _trabajo.PosiblesRetiradas());

        _erp.Fichajes.Add(Fichar(2, "067", DateTime.Now.AddMinutes(10), null));   // después de ubicar
        await new ActualizaTrabajo(_bd, _erp).Actualizar(["OF26-00001"]);

        var aviso = Assert.Single(await _trabajo.PosiblesRetiradas());
        Assert.Equal("067", aviso.Operario);
        Assert.Equal("SOL 001", aviso.Hueco);
    }

    [Fact]
    public async Task Los_huecos_devuelven_sus_marcas_como_booleanos()
    {
        var huecos = await new FabricaSql(_bd, new CatalogoFabrica(Path.Combine(AppContext.BaseDirectory, "fabrica.json")))
            .Huecos("CAL");

        Assert.Equal(22, huecos.Count(h => h.EsReproceso));
        Assert.Equal(2, huecos.Count(h => h.EsRevision));
    }
}
